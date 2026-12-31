import { MAX_TABLE_COLUMNS, MAX_TABLE_ROWS } from '@canvasflow/canvas-engine';
import { useT } from '../i18n';
import { InspectorRow, SegmentedControl, StepperControl } from './inspector';
import type { TableChoices } from './PropertiesPanel';
import { TABLE_HEADER_OPTIONS } from './style-options';

const upTo = (most: number) => Array.from({ length: most }, (_, i) => i + 1);
const COLUMN_STEPS = upTo(MAX_TABLE_COLUMNS);
const ROW_STEPS = upTo(MAX_TABLE_ROWS);

/** A table's own choices, for both style surfaces: its header, and how many columns and rows. */
export function TableRows({ table }: { table: TableChoices }) {
  const t = useT();
  return (
    <>
      <InspectorRow label={t('tables.header')}>
        <SegmentedControl
          label={t('tables.header')}
          value={table.header}
          options={TABLE_HEADER_OPTIONS}
          onChange={table.onHeader}
        />
      </InspectorRow>
      <InspectorRow label={t('tables.columns')}>
        <StepperControl
          label={t('tables.columns')}
          value={table.columns}
          steps={COLUMN_STEPS}
          format={String}
          decreaseLabel={t('tables.deleteColumn')}
          increaseLabel={t('tables.addColumn')}
          onChange={table.onColumns}
        />
      </InspectorRow>
      <InspectorRow label={t('tables.rows')}>
        <StepperControl
          label={t('tables.rows')}
          value={table.rows}
          steps={ROW_STEPS}
          format={String}
          decreaseLabel={t('tables.deleteRow')}
          increaseLabel={t('tables.addRow')}
          onChange={table.onRows}
        />
      </InspectorRow>
    </>
  );
}
