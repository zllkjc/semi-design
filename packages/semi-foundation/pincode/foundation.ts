import BaseFoundation, { DefaultAdapter } from '../base/foundation';
import { assertNotDisabled } from '../utils/command';


export interface PinCodeBaseProps {
    disabled?: boolean;
    value?: string;
    format?: "number" | "mixed" | RegExp | ((value: string) => boolean);
    onChange?: (value: string) => void;
    defaultValue?: string;
    count?: number;
    autoFocus?: boolean;
    onComplete?: (value: string) => void
}

export interface PinCodeBaseState {
    valueList: string[];
    currentActiveIndex: number
}

export interface PinCodeAdapter<P = Record<string, any>, S = Record<string, any>> extends DefaultAdapter<P, S> {
    onCurrentActiveIndexChange: (index: number) => Promise<void>|void;
    notifyValueChange: (values: string[]) => void;
    changeSpecificInputFocusState: (index: number, state: "blur" | "focus") => void;
    updateValueList: (newValueList: PinCodeBaseState['valueList']) => Promise<void>|void
}


class PinCodeFoundation<P = Record<string, any>, S = Record<string, any>> extends BaseFoundation<PinCodeAdapter<P, S>, P, S> {

    constructor(adapter: PinCodeAdapter<P, S>) {
        super({ ...adapter });
    }

    static numberReg = /^\d*$/;
    static mixedReg = /^[0-9a-zA-Z]$/;


    handleCurrentActiveIndexChange = (index: number, state: "focus"|"blur") => {
        if (state === "focus") {
            this._adapter.onCurrentActiveIndexChange(index);
        }
    }

    completeSingleInput = async (i: number, singleInputValue: string) => {
        await this._adapter.onCurrentActiveIndexChange(i + 1);
        const valueList = [...this.getState("valueList")];
        valueList[i] = singleInputValue;
        const count = this.getProp('count');
        const isLast = i + 1 > count - 1;
        await this._commitValueListAsync(valueList, false);
        if (isLast) {
            this._adapter.changeSpecificInputFocusState(i, "blur");
            this.getProp("onComplete")?.(valueList.join(""));
        } else {
            this._adapter.changeSpecificInputFocusState(i + 1, "focus");
        }
    }

    validateValue = (value: string = "") => {
        const format = this.getProp("format") as PinCodeBaseProps['format'];
        let validateFunction = (value: string) => true;
        if (typeof format === "string") {
            if (format === "number") {
                validateFunction = (value) => value.length === 0 || PinCodeFoundation.numberReg.test(value);
            } else if (format === "mixed") {
                validateFunction = (value: string) => value.length === 0 || PinCodeFoundation.mixedReg.test(value);
            }
        } else if (format instanceof RegExp) {
            validateFunction = (value: string) => (format as RegExp).test(value);
        } else if (typeof format === "function") {
            validateFunction = format;
        }
        return validateFunction(value);
    }

    getSemanticState() {
        const valueList: string[] = this.getState('valueList') || [];
        return { value: valueList.join(''), count: this.getProp('count') };
    }

    _commitValueList(valueList: string[], triggerComplete: boolean) {
        if (!this._isInProps('value')) {
            this.updateValueList(valueList);
        }
        this._adapter.notifyValueChange(valueList);
        if (triggerComplete) {
            this.getProp('onComplete')?.(valueList.join(''));
        }
    }

    async _commitValueListAsync(valueList: string[], triggerComplete: boolean) {
        this._adapter.notifyValueChange(valueList);
        if (!this._isInProps('value')) {
            await this.updateValueList(valueList);
        }
        if (triggerComplete) {
            this.getProp('onComplete')?.(valueList.join(''));
        }
    }

    /**
     * Semantic command to fill the full pin code while enforcing disabled, count,
     * character format validation, controlled/uncontrolled updates, and onComplete.
     */
    setCode(rawValue: unknown) {
        assertNotDisabled(this.getProp('disabled'), 'PinCode is disabled.');
        const raw = String(rawValue ?? '');
        const count = this.getProp('count') ?? 6;
        if (raw.length > count) {
            throw new Error(`PinCode accepts at most ${count} characters.`);
        }
        const chars = raw.split('');
        for (const ch of chars) {
            if (!this.validateValue(ch)) {
                throw new Error(`Invalid PinCode character "${ch}".`);
            }
        }
        this._commitValueList(chars, chars.length >= count);
    }

    clearCode() {
        assertNotDisabled(this.getProp('disabled'), 'PinCode is disabled.');
        this._commitValueList([], false);
    }

    updateValueList = async (newValueList: PinCodeBaseState['valueList']) => {
        this._adapter.updateValueList(newValueList);
    }

    handlePaste = async (e: ClipboardEvent, startInputIndex: number) => {
        // 在 Firefox 中，需要在函数开始时立即阻止默认粘贴行为
        // 否则 Firefox 可能在 preventDefault 调用前就执行默认粘贴，导致双重写入
        e.preventDefault();

        const textWillPaste = e.clipboardData.getData("text");
        const count = this.getProp("count");
        for (let i = startInputIndex, charIndex = 0;i < count && charIndex < textWillPaste.length;i++, charIndex++) {
            const currentChar = textWillPaste[charIndex];
            if (this.validateValue(currentChar)) {
                await this.completeSingleInput(i, currentChar);
            } else {
                break;
            }
        }
    }

    handleKeyDownOnSingleInput = (e: KeyboardEvent, index: number) => {
        const valueList = [...this.getState("valueList")];
        if (e.key === "Backspace" || e.key === "Delete") {
            if (valueList[index]) {
                valueList[index] = "";
                this._commitValueList(valueList, false);
            }
            const nextIndex = e.key === "Backspace"
                ? Math.max(0, index - 1)
                : Math.min(this.getProp("count") - 1, index + 1);
            this._adapter.changeSpecificInputFocusState(nextIndex, "focus");
            e.preventDefault();
        } else if (e.key === "ArrowLeft") {
            this._adapter.changeSpecificInputFocusState(Math.max(0, index - 1), "focus");
            e.preventDefault();
        } else if (e.key === "ArrowRight") {
            this._adapter.changeSpecificInputFocusState(Math.min(this.getProp("count") - 1, index + 1), "focus");
            e.preventDefault();
        }
    }


}


export default PinCodeFoundation;
