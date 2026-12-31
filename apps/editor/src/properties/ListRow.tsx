import { useT } from '../i18n';
import { InspectorRow, SegmentedControl } from './inspector';
import type { ListChoice } from './PropertiesPanel';
import { LIST_OPTIONS } from './style-options';

/** No list, bullets, numbers or boxes, shared by the panel and the halo. */
export function ListRow({ list }: { list: ListChoice }) {
  const t = useT();
  return (
    <InspectorRow label={t('lists.list')}>
      <SegmentedControl
        label={t('lists.list')}
        value={list.value}
        options={LIST_OPTIONS}
        onChange={list.onChange}
      />
    </InspectorRow>
  );
}
