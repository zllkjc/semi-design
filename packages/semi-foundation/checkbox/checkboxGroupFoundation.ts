import BaseFoundation, { DefaultAdapter } from '../base/foundation';
import warning from '../utils/warning';
import { assertNotDisabled, resolveOptionByTarget } from '../utils/command';
import { BasicCheckboxEvent } from './checkboxFoundation';

export interface CheckboxGroupOptionItem {
    value: unknown;
    label: string;
    disabled?: boolean
}

export interface CheckboxGroupAdapter extends DefaultAdapter{
    updateGroupValue: (value: any[]) => void;
    notifyChange: (value: any[]) => void
}
class CheckboxGroupFoundation extends BaseFoundation<CheckboxGroupAdapter> {
    static get checkboxGroupDefaultAdapter() {
        return {};
    }

    constructor(adapter: CheckboxGroupAdapter) {
        super({ ...CheckboxGroupFoundation.checkboxGroupDefaultAdapter, ...adapter });
    }

    init() {
        const { defaultValue, value } = this.getProps();
        if (typeof defaultValue !== 'undefined' && !Array.isArray(defaultValue)) {
            warning(true, 'Warning: [Semi CheckboxGroup] defaultValue should be an Array');
        }

        if (typeof value !== 'undefined' && !Array.isArray(value)) {
            warning(true, 'Warning: [Semi CheckboxGroup] value should be an Array');
        }
    }

    notifyChange(value: any[]) {
        this._adapter.notifyChange(value);
    }

    getSemanticState() {
        const val = this.getState('value');
        return { value: Array.isArray(val) ? [...val] : [] };
    }

    _commitValue(newValue: any[]) {
        if (!('value' in this.getProps())) {
            this._adapter.updateGroupValue(newValue);
        }
        this.notifyChange(newValue);
    }

    /**
     * Semantic command to replace checked values while preventing disabled option
     * additions or unchecking pre-selected disabled options.
     */
    setSelectedValues(items: CheckboxGroupOptionItem[], targets: unknown) {
        assertNotDisabled(this.getProp('disabled'), 'CheckboxGroup is disabled.');
        if (!Array.isArray(targets)) {
            throw new Error('value must be an array.');
        }
        const currentValues = Array.isArray(this.getState('value')) ? this.getState('value') : [];
        const nextValues: unknown[] = [];
        for (const target of targets) {
            const matched = resolveOptionByTarget(
                items,
                target,
                item => item.value,
                item => item.label,
                'Checkbox option'
            );
            if (!matched) {
                throw new Error(`Checkbox option "${String(target)}" not found.`);
            }
            if (matched.disabled && !currentValues.includes(matched.value)) {
                throw new Error(`Checkbox option "${matched.label}" is disabled.`);
            }
            if (!nextValues.includes(matched.value)) {
                nextValues.push(matched.value);
            }
        }
        for (const item of items) {
            if (item.disabled && currentValues.includes(item.value) && !nextValues.includes(item.value)) {
                throw new Error(`Checkbox option "${item.label}" is disabled and cannot be unchecked.`);
            }
        }
        this._commitValue(nextValues);
    }

    handleChange(evt: BasicCheckboxEvent) {
        const prevValue: any[] = this.getState('value');
        let newValue = [];

        if (evt.target.checked) {
            newValue = [...prevValue, evt.target.value];
        } else {
            newValue = prevValue.filter((itm, idx) => itm !== evt.target.value);
        }

        this._commitValue(newValue);
    }

    getFormatName() {
        const propName = this.getProp('name');
        const defaultName = 'default';
        return propName || defaultName;
    }

    handlePropValueChange(newPropValue: any[]) {
        if (Array.isArray(newPropValue)) {
            this._adapter.updateGroupValue(newPropValue);
        } else {
            // to adjust reset in Form.CheckboxGroup
            if (typeof newPropValue === 'undefined') {
                this._adapter.updateGroupValue([]);
            }
            warning(true, 'Warning: [Semi CheckboxGroup] value should be an Array');
        }
    }
}

export default CheckboxGroupFoundation;
