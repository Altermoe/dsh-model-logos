import type { ChangeEvent, FocusEvent, KeyboardEvent, MouseEvent, ReactElement } from 'react';
import { dshmlT } from './i18n';
import { h, React } from './runtime';

interface Choice {
  value: string;
  label: string;
  aliases?: readonly string[];
}

interface ChoiceGroup {
  label?: string;
  options: readonly Choice[];
}

interface AppearanceSelectProps {
  label: string;
  value: string;
  groups: readonly ChoiceGroup[];
  hook: { 'data-dshml-appearance-field': string } | { 'data-dshml-appearance-icon': string };
  disabled?: boolean;
  busy: boolean;
  minMenuWidth?: number;
  searchable?: boolean;
  onChange(value: string): void;
}

const MENU_GAP = 4;
const VIEWPORT_GAP = 8;
const MENU_HEIGHT = 280;

/** Open toward the side with enough space and keep the whole menu inside the viewport. */
function positionListbox(trigger: HTMLButtonElement, menu: HTMLElement, minWidth: number): void {
  const anchor = trigger.getBoundingClientRect();
  const viewport = trigger.ownerDocument.documentElement;
  const width = Math.min(Math.max(anchor.width, minWidth), viewport.clientWidth - VIEWPORT_GAP * 2);
  const left = Math.max(VIEWPORT_GAP, Math.min(anchor.left, viewport.clientWidth - VIEWPORT_GAP - width));
  menu.style.width = width + 'px';
  menu.style.left = left + 'px';
  menu.style.maxHeight = MENU_HEIGHT + 'px';

  const below = viewport.clientHeight - anchor.bottom - MENU_GAP - VIEWPORT_GAP;
  const above = anchor.top - MENU_GAP - VIEWPORT_GAP;
  const opensUp = below < menu.offsetHeight && above > below;
  menu.style.top = opensUp ? 'auto' : anchor.bottom + MENU_GAP + 'px';
  menu.style.bottom = opensUp ? viewport.clientHeight - anchor.top + MENU_GAP + 'px' : 'auto';
  menu.style.maxHeight = Math.max(0, Math.min(MENU_HEIGHT, opensUp ? above : below)) + 'px';
}

export function DshmlAppearanceSelect(props: AppearanceSelectProps): ReactElement {
  const id = React.useId();
  const labelId = id + '-label';
  const listId = id + '-list';
  const optionId = (index: number): string => listId + '-' + index;
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);
  const searchRef = React.useRef<HTMLInputElement>(null);
  const typed = React.useRef({ query: '', time: 0 });
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(0);
  const [query, setQuery] = React.useState('');
  const term = open ? query.trim().toLocaleLowerCase() : '';
  const allOptions = props.groups.flatMap((group) => group.options);
  const visibleGroups = term
    ? props.groups
        .map((group) => ({
          ...group,
          options: group.options.filter((option) =>
            [option.label, option.value, ...(option.aliases ?? [])].some((text) =>
              text.toLocaleLowerCase().includes(term),
            ),
          ),
        }))
        .filter((group) => group.options.length > 0)
    : props.groups;
  const options = term ? visibleGroups.flatMap((group) => group.options) : allOptions;
  const selected = Math.max(
    0,
    allOptions.findIndex((option) => option.value === props.value),
  );
  const activeId = open && options[active] ? optionId(active) : undefined;
  const blocked = props.disabled || props.busy;

  React.useLayoutEffect(() => {
    const trigger = buttonRef.current;
    const menu = menuRef.current;
    if (!open || !trigger || !menu) return;
    if (blocked) {
      setOpen(false);
      return;
    }
    const doc = trigger.ownerDocument;
    const view = doc.defaultView;
    // The top layer clears the Settings clipping and keeps its theme, DOM
    // ancestry and focus rules. Older engines still render the fixed menu.
    if (typeof menu.showPopover === 'function' && !menu.matches(':popover-open')) menu.showPopover();
    const position = (): void => positionListbox(trigger, menu, props.minMenuWidth ?? 0);
    position();
    searchRef.current?.focus({ preventScroll: true });
    const dismissOutside = (event: PointerEvent): void => {
      const path = event.composedPath();
      if (!path.includes(trigger) && !path.includes(menu)) setOpen(false);
    };
    const dismissOnScroll = (event: Event): void => {
      const target = event.target;
      if (target instanceof Node && target.contains(trigger)) setOpen(false);
    };
    doc.addEventListener('pointerdown', dismissOutside, true);
    doc.addEventListener('scroll', dismissOnScroll, true);
    view?.addEventListener('resize', position);
    return () => {
      doc.removeEventListener('pointerdown', dismissOutside, true);
      doc.removeEventListener('scroll', dismissOnScroll, true);
      view?.removeEventListener('resize', position);
    };
  }, [open, blocked, props.minMenuWidth]);

  React.useLayoutEffect(() => {
    const list = listRef.current;
    const option = list?.querySelector('[data-active="true"]');
    if (!open || !list || !option) return;
    const bounds = list.getBoundingClientRect();
    const row = option.getBoundingClientRect();
    if (row.top < bounds.top) list.scrollTop += row.top - bounds.top;
    if (row.bottom > bounds.bottom) list.scrollTop += row.bottom - bounds.bottom;
  }, [open, active, term]);

  function show(index: number): void {
    if (!open) setQuery('');
    setActive(index);
    setOpen(true);
  }

  function close(): void {
    typed.current.query = '';
    setOpen(false);
  }

  function choose(index: number): void {
    const option = options[index];
    buttonRef.current?.focus({ preventScroll: true });
    close();
    if (!blocked && option && option.value !== props.value) props.onChange(option.value);
  }

  function moveActive(direction: number): void {
    if (options.length) setActive(Math.max(0, Math.min(options.length - 1, active + direction)));
  }

  function onSearchKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.nativeEvent.isComposing || (event.key === 'Tab' && !event.shiftKey)) return;
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        if (options.length) {
          const direction = event.key === 'ArrowDown' ? 1 : -1;
          setActive((active + direction + options.length) % options.length);
        }
        break;
      case 'Enter':
        if (activeId) choose(active);
        break;
      case 'Tab':
      case 'Escape':
        buttonRef.current?.focus({ preventScroll: true });
        close();
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
    if (blocked) return;
    const { key } = event;
    switch (key) {
      case 'ArrowDown':
      case 'ArrowUp':
        if (open) moveActive(key === 'ArrowDown' ? 1 : -1);
        else show(selected);
        break;
      case 'Home':
      case 'End':
        show(key === 'Home' ? 0 : options.length - 1);
        break;
      case 'Enter':
      case ' ':
        if (open) choose(active);
        else show(selected);
        break;
      case 'Escape':
        if (!open) return;
        close();
        break;
      case 'Tab':
        close();
        return;
      default: {
        if (key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey || event.nativeEvent.isComposing) return;
        if (props.searchable) {
          show(0);
          setQuery(key);
          break;
        }
        const letter = key.toLocaleLowerCase();
        const now = performance.now();
        const previous = now - typed.current.time < 650 ? typed.current.query : '';
        const prefix = previous === letter ? letter : previous + letter;
        typed.current = { query: prefix, time: now };
        const start = open && previous !== prefix && prefix.length > 1 ? active : (open ? active : selected) + 1;
        for (let offset = 0; offset < options.length; offset++) {
          const index = (start + offset) % options.length;
          if (options[index]?.label.toLocaleLowerCase().startsWith(prefix)) {
            show(index);
            break;
          }
        }
      }
    }
    event.preventDefault();
    event.stopPropagation();
  }

  let index = 0;
  const groups = open
    ? visibleGroups.map((group) =>
        h('div', { key: group.label ?? '', role: group.label ? 'group' : 'presentation', 'aria-label': group.label }, [
          group.label
            ? h('div', { key: 'label', className: 'dshml-appearance-menu-heading', 'aria-hidden': true }, group.label)
            : null,
          ...group.options.map((option) => {
            const at = index++;
            const current = option.value === props.value;
            return h(
              'div',
              {
                key: option.value,
                id: optionId(at),
                className: 'dshml-combo-item',
                role: 'option',
                'data-value': option.value,
                'data-active': at === active,
                'aria-selected': current,
                onMouseDown(event: MouseEvent) {
                  event.preventDefault();
                },
                onClick: () => choose(at),
              },
              [
                h('span', { key: 'text' }, option.label),
                current
                  ? h(
                      'svg',
                      { key: 'check', viewBox: '0 0 14 14', 'aria-hidden': true },
                      h('path', {
                        d: 'm3 7 2.5 2.5L11 4',
                        fill: 'none',
                        stroke: 'currentColor',
                        strokeWidth: 1.5,
                        strokeLinecap: 'round',
                        strokeLinejoin: 'round',
                      }),
                    )
                  : null,
              ],
            );
          }),
        ]),
      )
    : null;

  const searchLabel = props.searchable ? dshmlT('picker.search') + '…' : '';
  return h(
    'div',
    {
      className: 'dshml-section-field',
      onBlur(event: FocusEvent<HTMLDivElement>) {
        if (open && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close();
      },
    },
    [
      h('label', { key: 'label', id: labelId, htmlFor: id, className: 'dshml-section-field-label' }, props.label),
      h(
        'button',
        {
          key: 'button',
          id,
          ref: buttonRef,
          type: 'button',
          className: 'dshml-section-input dshml-appearance-select',
          role: 'combobox',
          'aria-labelledby': labelId,
          'aria-controls': open ? listId : undefined,
          'aria-expanded': open,
          'aria-activedescendant': props.searchable ? undefined : activeId,
          'aria-disabled': blocked || undefined,
          'data-value': props.value,
          ...props.hook,
          disabled: props.disabled,
          onKeyDown,
          onClick(event: MouseEvent<HTMLButtonElement>) {
            if (blocked) return;
            if (open) close();
            else {
              event.currentTarget.focus({ preventScroll: true });
              show(selected);
            }
          },
        },
        [
          h('span', { key: 'value', className: 'dshml-combo-label' }, allOptions[selected]?.label),
          h(
            'svg',
            { key: 'chevron', className: 'dshml-combo-chevron', viewBox: '0 0 14 14', 'aria-hidden': true },
            h('path', {
              d: 'm4 5.5 3 3 3-3',
              fill: 'none',
              stroke: 'currentColor',
              strokeWidth: 1.5,
              strokeLinecap: 'round',
              strokeLinejoin: 'round',
            }),
          ),
        ],
      ),
      open
        ? h(
            'div',
            {
              key: 'menu',
              ref: menuRef,
              popover: 'manual',
              className: 'dshml-combo-menu dshml-appearance-menu',
            },
            [
              props.searchable
                ? h('input', {
                    key: 'search',
                    ref: searchRef,
                    type: 'search',
                    className: 'dshml-appearance-search',
                    'aria-label': searchLabel,
                    'aria-controls': listId,
                    'aria-activedescendant': activeId,
                    placeholder: searchLabel,
                    autoComplete: 'off',
                    spellCheck: false,
                    value: query,
                    onChange(event: ChangeEvent<HTMLInputElement>) {
                      if (listRef.current) listRef.current.scrollTop = 0;
                      setQuery(event.target.value);
                      setActive(0);
                    },
                    onKeyDown: onSearchKeyDown,
                  })
                : null,
              h(
                'div',
                {
                  key: 'list',
                  ref: listRef,
                  id: listId,
                  className: 'dshml-appearance-list',
                  role: 'listbox',
                  'aria-labelledby': labelId,
                },
                groups,
              ),
              props.searchable && !options.length
                ? h(
                    'div',
                    { key: 'empty', role: 'status', className: 'dshml-appearance-empty' },
                    dshmlT('picker.noMatch'),
                  )
                : null,
            ],
          )
        : null,
    ],
  );
}
