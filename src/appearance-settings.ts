import type { ChangeEvent, ReactElement } from 'react';
import { DSHML_APPEARANCE_OPTIONS, dshmlStyledBrandSvg } from './appearance';
import { dshmlBrandName, dshmlT } from './i18n';
import { LOGOS } from './logos';
import { dshmlClearBrandAppearance, dshmlSetAppearance } from './overrides';
import { h, React } from './runtime';
import type { DshmlAppearance, DshmlAppearanceDefaults } from './types';

const BRANDS = Object.entries(LOGOS).toSorted(([a], [b]) => a.localeCompare(b));

/** One native scope selector keeps every built-in accessible by keyboard, including vendor/model aliases. */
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
    const stored = global || field === 'size' ? appearance[field] : (override?.[field] ?? '');
    const options: ReactElement[] = DSHML_APPEARANCE_OPTIONS[field].map((value) =>
      h('option', { key: value, value }, dshmlT('appearance.' + value)),
    );
    if (!global) {
      options.unshift(
        h(
          'option',
          { key: 'inherit', value: '' },
          dshmlT('appearance.inherit', { value: dshmlT('appearance.' + appearance[field]) }),
        ),
      );
    }
    return h('label', { key: field, className: 'dshml-section-field' }, [
      h('span', { key: 'label', className: 'dshml-section-field-label' }, dshmlT('appearance.' + field)),
      h(
        'select',
        {
          key: 'select',
          className: 'dshml-section-input',
          value: stored,
          disabled,
          'data-dshml-appearance-field': field,
          onChange(event: ChangeEvent<HTMLSelectElement>) {
            const value = event.currentTarget.value;
            void save(() => dshmlSetAppearance(field, value || null, key || null));
          },
        },
        options,
      ),
    ]);
  }

  const brandGroups = (['vendor', 'model'] as const).map((group) =>
    h(
      'optgroup',
      { key: group, label: dshmlT(group === 'vendor' ? 'picker.vendors' : 'picker.models') },
      BRANDS.filter(([, logo]) => logo.group === group).map(([brand, logo]) => {
        const name = dshmlBrandName(brand, logo.title);
        const label = appearance.icons[brand] ? dshmlT('appearance.customized', { name }) : name;
        return h('option', { key: brand, value: brand }, label);
      }),
    ),
  );
  const previewAppearance = global ? { ...appearance, icons: {} } : appearance;
  const previews = (global ? ['openai', 'google'] : [key]).map((brand) => {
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
        h('label', { key: 'scope', className: 'dshml-section-field' }, [
          h('span', { key: 'label', className: 'dshml-section-field-label' }, dshmlT('appearance.scope')),
          h(
            'select',
            {
              key: 'select',
              className: 'dshml-section-input',
              value: key,
              disabled: pending,
              'data-dshml-appearance-icon': '1',
              onChange(event: ChangeEvent<HTMLSelectElement>) {
                setKey(event.currentTarget.value);
                setFailed(false);
              },
            },
            [h('option', { key: 'global', value: '' }, dshmlT('appearance.global')), ...brandGroups],
          ),
        ]),
        fieldSelect('plate'),
        fieldSelect('color'),
        global
          ? fieldSelect('size')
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
      failed
        ? h('p', { key: 'error', className: 'dshml-section-error', role: 'alert' }, dshmlT('picker.saveFailed'))
        : null,
    ],
  );
}
