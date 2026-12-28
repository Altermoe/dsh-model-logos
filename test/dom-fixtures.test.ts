import { describe, expect, it } from 'vitest';
import { createDirectoryFixture, readFixture, selectHosts } from '../scripts/dom-fixtures';

const account = {
  accountProvider: { id: 'account', displayName: 'DeepSeek 账号' },
  accountModels: [{ id: 'model', name: 'Model' }],
};

describe('DSH fixture matrix', () => {
  const hosts = selectHosts(null, false);

  it('covers both 0.3 boundaries and both 0.4 composer layouts', () => {
    expect(hosts.map(({ version }) => version)).toEqual(['0.3.0-rc.1', '0.3.0-rc.5', '0.4.0-alpha.1', '0.4.0-rc.1']);
    expect(selectHosts(null, true)).toEqual([hosts.at(-1)]);
    expect(() => selectHosts('0.4.0-alpha.2', false)).toThrow('--dsh-version');
    expect(() => selectHosts('', false)).toThrow('--dsh-version');
  });

  it.each(hosts)('isolates the $version composer and service contract', (host) => {
    expect(selectHosts(host.version, false)).toEqual([host]);
    const page = readFixture(host);
    const { service } = createDirectoryFixture(host.template, account);
    expect(page).toContain(host.modelsClassPrefix + '_modelRow');
    expect(page.match(/id="dshml-fixture-composer"/g)).toHaveLength(1);
    expect(service.directoryFor).toBeTypeOf('function');
    const shared = host.version.startsWith('0.4.');
    expect(host.scopedModelSlot).toBe(host.version === '0.4.0-rc.1');
    expect(page.includes('<svg class="dshml-composer-stock-icon"')).toBe(!shared);
    expect(page.includes('model_triggerEffort')).toBe(!shared);
    expect(page.includes('model_triggerIcon"><svg')).toBe(shared);
    expect(page.includes('model_triggerCaption')).toBe(shared);
    expect(page.includes('dshml-fixture-auxiliary')).toBe(shared);
    expect('catalogState' in service).toBe(shared);
    expect('pickerGroups' in service).toBe(shared);
  });
});
