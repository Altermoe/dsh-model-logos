/** DSH host samples for the Edge gate. CI reads the same version keys. */
import { readFileSync } from 'node:fs';
import hosts from '../test/fixtures/hosts.json' with { type: 'json' };

export interface DomHost {
  version: string;
  template: 'session' | 'shared';
  modelsClassPrefix: string;
  scopedModelSlot: boolean;
}

const profiles: DomHost[] = Object.entries(hosts).map(([version, { template, modelsClassPrefix, scopedModelSlot }]) => {
  if (template !== 'session' && template !== 'shared') throw new Error('Unknown DOM template for DSH ' + version);
  return { version, template, modelsClassPrefix, scopedModelSlot };
});

export function selectHosts(version: string | null, screenshot: boolean): DomHost[] {
  if (version === null) return screenshot ? profiles.slice(-1) : profiles;
  const host = profiles.find((entry) => entry.version === version);
  if (!host) throw new Error('Expected --dsh-version ' + Object.keys(hosts).join(' | '));
  return [host];
}

/** Vary the CSS Modules hash in both the page and test queries. Never rewrite client.js. */
export function hostMarkup(source: string, host: DomHost): string {
  return source.replaceAll('jrmgQW_', host.modelsClassPrefix + '_');
}

function read(name: string): string {
  return readFileSync(new URL('../test/fixtures/' + name + '.html', import.meta.url), 'utf8');
}

export function readFixture(host: DomHost): string {
  return hostMarkup(
    read('settings-models').replace('<!-- host templates -->', () => read(host.template)),
    host,
  );
}

interface Account {
  accountProvider: { id: string; displayName: string };
  accountModels: Array<{ id: string; name: string }>;
}

/** Serialized into each page. Only the shared catalog host exposes picker APIs. */
export function createDirectoryFixture(template: DomHost['template'], config: Account) {
  const session = {
    directoryFor(): never {
      throw new Error('The plugin must not open a session directory');
    },
  };
  if (template === 'session') return { service: session };

  // Duplicate gateway labels force the plugin to distinguish routes from captions.
  const groups = [
    { id: config.accountProvider.id, name: 'DeepSeek Account', models: config.accountModels },
    ...['gateway-a', 'gateway-b'].map((id) => ({ id, name: 'Gateway', models: [{ id: 'claude', name: 'Claude' }] })),
  ];
  let catalog = { value: { groups }, status: 'ready', error: null };
  const listeners = new Set<() => void>();
  return {
    service: {
      ...session,
      catalogState: {
        getSnapshot: () => catalog,
        subscribe(listener: () => void) {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      },
      pickerGroups(input: typeof groups) {
        return input.map((group) =>
          group.id === config.accountProvider.id ? { ...group, name: config.accountProvider.displayName } : group,
        );
      },
    },
    picker: {
      listeners,
      removeGroup(id: string) {
        catalog = { ...catalog, value: { groups: catalog.value.groups.filter((group) => group.id !== id) } };
        for (const listener of listeners) listener();
      },
    },
  };
}
