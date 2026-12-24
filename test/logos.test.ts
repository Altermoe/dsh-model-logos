/**
 * Grouping and prominence tests: every brand mark belongs to exactly one picker
 * group, the generated ranking covers both groups with contiguous ranks, and the
 * aliases that reuse a parent mark keep the model title. The search helper is
 * pure, so the picker's filter/order rules are tested without a DOM.
 */
import { describe, expect, it } from 'vitest';

import { LOGOS, SHARED_VENDOR_MARKS, filterLogoGroups, groupLogoEntries } from '../src/logos';
import { LOGO_RANKS, RANKING_DATE } from '../src/logos/ranking';
import { LOGO_KEYS, PICKER_ONLY_KEYS, VENDOR_CHANNELS } from '../src/match';
import { isKnownLogoKey, resolveProviderIcon } from '../src/resolve';

const VENDOR_KEYS = [
  'ai2',
  'alibaba',
  'antgroup',
  'anthropic',
  'arcee',
  'aws',
  'azure',
  'baai',
  'baidu',
  'baiducloud',
  'basalt',
  'baseten',
  'bfl',
  'bytedance',
  'cerebras',
  'chutes',
  'cloudflare',
  'cohere',
  'deepcogito',
  'deepinfra',
  'dotsstudio',
  'essentialai',
  'featherless',
  'fireworks',
  'fishaudio',
  'friendli',
  'github',
  'google',
  'groq',
  'huggingface',
  'hyperbolic',
  'ibm',
  'jina',
  'lg',
  'liquid',
  'lmstudio',
  'meta',
  'microsoft',
  'moonshot',
  'nebius',
  'nousresearch',
  'novita',
  'nvidia',
  'ollama',
  'openai',
  'opencode',
  'openrouter',
  'radius',
  'replicate',
  'sambanova',
  'siliconcloud',
  'strata',
  'tencent',
  'tii',
  'together',
  'typesafe',
  'upstage',
  'vercel',
  'vllm',
  'volcengine',
  'xai',
  'xiaomi',
  'xinference',
  'zhipu',
] as const;

const MODEL_KEYS = [
  'antling',
  'aya',
  'bge',
  'claude',
  'cogito',
  'command',
  'deepseek',
  'dotsocr',
  'doubao',
  'ernie',
  'exaone',
  'falcon',
  'fishspeech',
  'flux',
  'gemini',
  'gemma',
  'glm',
  'gpt',
  'granite',
  'grok',
  'hailuo',
  'hermes',
  'hunyuan',
  'internlm',
  'jinaembeddings',
  'kimi',
  'lfm',
  'llama',
  'llava',
  'longcat',
  'minimax',
  'mistral',
  'nemotron',
  'nova',
  'olmo',
  'perplexity',
  'phi',
  'qwen',
  'rnj',
  'rwkv',
  'sensenova',
  'skywork',
  'solar',
  'stepfun',
  'trinity',
  'xiaomimimo',
  'yi',
] as const;

const rankOf = (key: string): number => {
  const rank = LOGO_RANKS[key];
  if (typeof rank !== 'number') throw new Error(`missing rank for ${key}`);
  return rank;
};

describe('logo grouping', () => {
  it('puts every mark in exactly one group and covers the expected key sets', () => {
    const vendor = Object.keys(LOGOS)
      .filter((key) => LOGOS[key]?.group === 'vendor')
      .sort();
    const model = Object.keys(LOGOS)
      .filter((key) => LOGOS[key]?.group === 'model')
      .sort();
    expect(vendor).toEqual([...VENDOR_KEYS].sort());
    expect(model).toEqual([...MODEL_KEYS].sort());
    expect([...vendor, ...model].sort()).toEqual([...LOGO_KEYS].sort());
    expect(vendor.filter((key) => model.includes(key))).toEqual([]);
  });

  it('groups and sorts by prominence rank, then title', () => {
    const groups = groupLogoEntries(LOGOS, LOGO_RANKS);
    expect(groups.vendor.length).toBe(VENDOR_KEYS.length);
    expect(groups.model.length).toBe(MODEL_KEYS.length);
    for (const entries of [groups.vendor, groups.model]) {
      for (let index = 1; index < entries.length; index++) {
        const previous = entries[index - 1];
        const current = entries[index];
        if (previous === undefined || current === undefined) continue;
        expect(previous.rank).toBeLessThanOrEqual(current.rank);
      }
    }
  });

  it('filters both groups by key or title, case-insensitively', () => {
    const groups = groupLogoEntries(LOGOS, LOGO_RANKS);
    const qwen = filterLogoGroups(groups, '  QWEN ');
    expect(qwen.model.map((entry) => entry.key)).toContain('qwen');
    expect(qwen.vendor).toEqual([]);
    const openai = filterLogoGroups(groups, 'openai');
    expect(openai.vendor.map((entry) => entry.key)).toContain('openai');
    expect(openai.model).toEqual([]);
    expect(filterLogoGroups(groups, '').vendor.length).toBe(groups.vendor.length);
    expect(filterLogoGroups(groups, 'no-such-brand-xyz')).toEqual({ vendor: [], model: [] });
  });

  it('offers Basalt as a manual vendor choice for a local engine', () => {
    const matches = filterLogoGroups(groupLogoEntries(LOGOS, LOGO_RANKS), '  BaSaLt ');
    expect(matches.vendor).toMatchObject([{ key: 'basalt', title: 'Basalt' }]);
    expect(matches.model).toEqual([]);
    expect(PICKER_ONLY_KEYS).toContain('basalt');
    expect(resolveProviderIcon({}, 'basalt').key).toBeNull();
    expect(resolveProviderIcon({ local: 'basalt' }, 'local')).toMatchObject({ key: 'basalt', source: 'override' });
  });

  it('filters by caller-supplied localized aliases as well', () => {
    const groups = groupLogoEntries(LOGOS, LOGO_RANKS);
    const aliases = (entry: { key: string }): readonly string[] => (entry.key === 'qwen' ? ['千问'] : []);
    const zh = filterLogoGroups(groups, '千问', aliases);
    expect(zh.model.map((entry) => entry.key)).toEqual(['qwen']);
    expect(zh.vendor).toEqual([]);
    // The alias never hides the key/title match, and English still works.
    expect(filterLogoGroups(groups, 'Qwen', aliases).model.map((entry) => entry.key)).toEqual(['qwen']);
    expect(filterLogoGroups(groups, '千问')).toEqual({ vendor: [], model: [] });
  });

  it('keeps every legacy override key valid', () => {
    for (const key of ['openai', 'zhipu', 'kimi', 'antling', 'xiaomi', 'meta', 'microsoft', 'nvidia', 'aws']) {
      expect(isKnownLogoKey(key), `${key} must stay a known key`).toBe(true);
    }
  });

  it('never maps an official vendor channel to a model-only mark by accident', () => {
    for (const key of Object.values(VENDOR_CHANNELS)) {
      const entry = LOGOS[key];
      expect(entry, `${key} needs artwork`).toBeDefined();
      if (entry === undefined) continue;
      const shared = SHARED_VENDOR_MARKS.includes(key);
      expect(entry.group === 'vendor' || shared, `${key} is neither vendor nor a shared mark`).toBe(true);
    }
  });
});

describe('logo prominence', () => {
  it('covers every key with contiguous, unique ranks inside each group', () => {
    expect(RANKING_DATE).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const [group, keys] of [
      ['vendor', VENDOR_KEYS],
      ['model', MODEL_KEYS],
    ] as const) {
      const ranks = keys.map(rankOf).sort((a, b) => a - b);
      expect(ranks, `${group} ranks`).toEqual(Array.from({ length: keys.length }, (_, index) => index + 1));
    }
    for (const key of Object.keys(LOGO_RANKS)) {
      expect(LOGO_KEYS.includes(key), `rank for unknown key ${key}`).toBe(true);
    }
  });

  it('keeps the leading model families in the top eight and ahead of Yi and Ant Ling', () => {
    for (const leader of ['gpt', 'claude', 'deepseek']) {
      expect(rankOf(leader), leader).toBeLessThanOrEqual(8);
      for (const comparison of ['yi', 'antling']) {
        expect(rankOf(leader), `${leader} vs ${comparison}`).toBeLessThan(rankOf(comparison));
      }
    }
  });

  it('keeps the leading vendors in the top ten and ahead of Radius and TypeSafe', () => {
    for (const leader of ['openai', 'anthropic', 'google']) {
      expect(rankOf(leader), leader).toBeLessThanOrEqual(10);
      for (const comparison of ['radius', 'typesafe']) {
        expect(rankOf(leader), `${leader} vs ${comparison}`).toBeLessThan(rankOf(comparison));
      }
    }
  });

  it('reuses the parent mark for model aliases without a distinct official logo', () => {
    for (const [modelKey, vendorKey] of [
      ['gpt', 'openai'],
      ['llama', 'meta'],
      ['phi', 'microsoft'],
      ['nemotron', 'nvidia'],
      ['nova', 'aws'],
      ['ernie', 'baidu'],
      ['olmo', 'ai2'],
      ['trinity', 'arcee'],
      ['bge', 'baai'],
      ['cogito', 'deepcogito'],
      ['dotsocr', 'dotsstudio'],
      ['rnj', 'essentialai'],
      ['fishspeech', 'fishaudio'],
      ['granite', 'ibm'],
      ['jinaembeddings', 'jina'],
      ['exaone', 'lg'],
      ['lfm', 'liquid'],
      ['hermes', 'nousresearch'],
      ['falcon', 'tii'],
      ['solar', 'upstage'],
      // The Zhipu/GLM correction: the company mark and the model mark are the
      // same official black-tile Z, so the shared glyph is deliberate.
      ['glm', 'zhipu'],
    ] as const) {
      expect(LOGOS[modelKey]?.svg, `${modelKey} must reuse ${vendorKey}'s official glyph`).toBe(LOGOS[vendorKey]?.svg);
      expect(LOGOS[modelKey]?.title).not.toBe(LOGOS[vendorKey]?.title);
    }
  });
});
