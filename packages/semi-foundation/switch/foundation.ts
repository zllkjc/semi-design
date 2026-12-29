import BaseFoundation, { DefaultAdapter } from '../base/foundation';
import warning from '../utils/warning';
import { assertNotDisabled } from '../utils/command';

export interface SwitchAdapter<P = Record<string, any>, S = Record<string, any>> extends DefaultAdapter<P, S> {
    setNativeControlChecked: (nativeControlChecked: boolean | undefined) => void;
    setNativeControlDisabled: (nativeControlDisabled: boolean | undefined) => void;
    setFocusVisible: (focusVisible: boolean) => void;
    notifyChange: (checked: boolean, e: any) => void
}

export default class SwitchFoundation<P = Record<string, any>, S = Record<string, any>> extends BaseFoundation<SwitchAdapter<P, S>, P, S> {

    constructor(adapter: SwitchAdapter<P, S>) {
        super({ ...adapter });
    }

    init(): void {
        const { disabled } = this.getProps();
        this.setDisabled(disabled);
    }

    setChecked(checked: boolean | undefined): void {
        this._adapter.setNativeControlChecked(checked);
    }

    setDisabled(disabled: boolean | undefined): void {
        this._adapter.setNativeControlDisabled(disabled);
    }

    isUnavailable(): boolean {
        return Boolean(
            this.getState('nativeControlDisabled') ||
            this.getProp('disabled') ||
            this.getProp('loading')
        );
    }

    getSemanticState() {
        return { checked: Boolean(this.getState('nativeControlChecked')) };
    }

    _commitChecked(next: boolean, createEvent?: (checked: boolean) => any): void {
        const evt = createEvent ? createEvent(next) : { target: { checked: next }, currentTarget: { checked: next } };
        this.handleChange(next, evt);
    }

    toggle(createEvent?: (checked: boolean) => any): void {
        assertNotDisabled(this.isUnavailable(), 'Switch is disabled or loading.');
        this._commitChecked(!this.getState('nativeControlChecked'), createEvent);
    }

    setCheckedValue(checked: unknown, createEvent?: (checked: boolean) => any): void {
        assertNotDisabled(this.isUnavailable(), 'Switch is disabled or loading.');
        const next = Boolean(checked);
        if (next === Boolean(this.getState('nativeControlChecked'))) {
            return;
        }
        this._commitChecked(next, createEvent);
    }

    handleChange(checked: boolean, e: any): void {
        if (typeof this.getProps().checked === 'undefined') {
            this._adapter.setNativeControlChecked(checked);
        }
        this._adapter.notifyChange(checked, e);
    }

    handleFocusVisible = (event: any) => {
        const { target } = event;
        try {
            if (target.matches(':focus-visible')) {
                this._adapter.setFocusVisible(true);
            }
        } catch (error) {
            warning(true, 'Warning: [Semi Switch] The current browser does not support the focus-visible');
        }
    }

    handleBlur = () => {
        this._adapter.setFocusVisible(false);
    }

    destroy(): void {}
}
