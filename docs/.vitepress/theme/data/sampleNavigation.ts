import type { SampleDataset, SampleOperation } from './sampleData';

export type SampleView = 'table' | 'json' | 'plan';
export type SampleLinks = Record<string, { href: string; label: string }>;

export function availableView(item: SampleOperation | undefined, requested: string | null): SampleView {
  if (item?.status !== 'passed') return 'table';
  if (requested === 'plan' && item.execution?.plan !== undefined) return 'plan';
  return requested === 'json' ? 'json' : 'table';
}

export function sampleSelection(dataset: SampleDataset, params: URLSearchParams) {
  const requested = params.get('example');
  const item = dataset.examples.find(row => row.id === requested)
    ?? dataset.examples.find(row => row.id === dataset.defaultExampleId)
    ?? dataset.examples[0];
  return { id: item.id, view: availableView(item, params.get('view')) };
}

export function sampleUrl(href: string, item: SampleOperation | undefined, requested: SampleView) {
  const url = new URL(href);
  const view = availableView(item, requested);
  if (item) url.searchParams.set('example', item.id);
  else url.searchParams.delete('example');
  if (view === 'table') url.searchParams.delete('view');
  else url.searchParams.set('view', view);
  return url;
}
