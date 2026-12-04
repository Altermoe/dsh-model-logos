import type { ReactElement } from 'react';
import { DSHML_APPEARANCE_OPTIONS, dshmlStyledBrandSvg } from './appearance';
import { DshmlAppearanceSelect } from './appearance-select';
import { dshmlBrandName, dshmlBrandNameAliases, dshmlT } from './i18n';
import { LOGOS } from './logos';
import { dshmlClearBrandAppearance, dshmlSetAppearance } from './overrides';
import { h, React } from './runtime';
import type { DshmlAppearance, DshmlAppearanceDefaults } from './types';

const BRANDS = Object.entries(LOGOS).toSorted(([a], [b]) => a.localeCompare(b));

export function DshmlAppearanceSettings(props: { appearance: DshmlAppearance; writable: boolean }): ReactElement {
  const [key, setKey] = React.useState('');
  const [pending, setPending] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const { appearance } = props;
  const global = key === '';
  const override = appearance.icons[key];
  const disabled = !props.writable || pending;

  async function save(write: () => Promise<boolean>): Promise<void> {
    setPending(true);
    setFailed(false);
    try {
      setFailed(!(await write()));
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  function fieldSelect(field: keyof DshmlAppearanceDefaults): ReactElement {
    const brandField = !global && (field === 'plate' || field === 'color');
    const stored = brandField ? (override?.[field] ?? '') : appearance[field];
    const options: { value: string; label: string }[] = DSHML_APPEARANCE_OPTIONS[field].map((value) => ({
      value,
      label: dshmlT('appearance.' + value),
    }));
    if (brandField) {
      options.unshift({
        value: '',
        label: dshmlT('appearance.inherit', { value: dshmlT('appearance.' + appearance[field]) }),
      });
    }
    return h(DshmlAppearanceSelect, {
      key: field,
      label: dshmlT('appearance.' + field),
      value: stored,
      disabled: !props.writable,
      busy: pending,
      hook: { 'data-dshml-appearance-field': field },
      groups: [{ options }],
      onChange(value: string) {
        void save(() => dshmlSetAppearance(field, value || null, key || null));
      },
    });
  }

  const brandGroups = [
    { options: [{ value: '', label: dshmlT('appearance.global') }] },
    ...(['vendor', 'model'] as const).map((group) => ({
      label: dshmlT(group === 'vendor' ? 'picker.vendors' : 'picker.models'),
      options: BRANDS.filter(([, logo]) => logo.group === group).map(([brand, logo]) => {
        const name = dshmlBrandName(brand, logo.title);
        const label = appearance.icons[brand] ? dshmlT('appearance.customized', { name }) : name;
        return { value: brand, label, aliases: [logo.title, ...dshmlBrandNameAliases(brand)] };
      }),
    })),
  ];
  const previewAppearance = global ? { ...appearance, icons: {} } : appearance;
  const previews = (global ? ['openai', 'google', 'deepseek'] : [key]).map((brand) => {
    const logo = LOGOS[brand];
    if (!logo) return null;
    return h('span', {
      key: brand,
      className: 'dshml-section-mark',
      title: dshmlBrandName(brand, logo.title),
      'aria-hidden': 'true',
      dangerouslySetInnerHTML: { __html: dshmlStyledBrandSvg(previewAppearance, brand, logo.svg) },
    });
  });
  return h(
    'section',
    { className: 'dshml-section-group dshml-section-appearance', 'data-dshml-appearance-settings': '1' },
    [
      h('div', { key: 'title', className: 'dshml-section-group-head' }, [
        h('span', { key: 'text', className: 'dshml-section-group-title' }, dshmlT('appearance.title')),
        ...previews,
      ]),
      h('div', { key: 'fields', className: 'dshml-section-fields' }, [
        h(DshmlAppearanceSelect, {
          key: 'scope',
          label: dshmlT('appearance.scope'),
          value: key,
          busy: pending,
          hook: { 'data-dshml-appearance-icon': '1' },
          groups: brandGroups,
          minMenuWidth: 224,
          searchable: true,
          onChange(value: string) {
            setKey(value);
            setFailed(false);
          },
        }),
        fieldSelect('plate'),
        fieldSelect('color'),
        global
          ? null
          : h(
              'button',
              {
                key: 'reset',
                type: 'button',
                className: 'dshml-section-btn',
                disabled: disabled || !override,
                'data-dshml-appearance-reset': '1',
                onClick: () => void save(() => dshmlClearBrandAppearance(key)),
              },
              dshmlT('appearance.reset'),
            ),
      ]),
      global
        ? h('div', { key: 'sizing', className: 'dshml-section-fields' }, [fieldSelect('size'), fieldSelect('sizing')])
        : null,
      failed
        ? h('p', { key: 'error', className: 'dshml-section-error', role: 'alert' }, dshmlT('picker.saveFailed'))
        : null,
    ],
  );
}
