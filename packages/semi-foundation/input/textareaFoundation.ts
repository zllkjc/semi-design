import BaseFoundation, { DefaultAdapter, noopFunction } from '../base/foundation';
import {
    noop,
    isFunction,
    isNumber,
    isString
} from 'lodash';
import calculateNodeHeight from './util/calculateNodeHeight';
import getSizingData from './util/getSizingData';
import truncateValue from './util/truncateValue';
import { assertNotDisabled } from '../utils/command';

export interface TextAreaDefaultAdapter {
    notifyChange: noopFunction;
    setValue: noopFunction;
    toggleFocusing: noopFunction;
    notifyFocus: noopFunction;
    notifyBlur: noopFunction;
    notifyKeyDown: noopFunction;
    notifyEnterPress: noopFunction;
    toggleHovering(hovering: boolean): void;
    notifyClear(e: any): void;
    notifyCompositionStart(e: any): void;
    notifyCompositionEnd(e: any): void;
    notifyCompositionUpdate(e: any): void
}

export interface TextAreaAdapter extends Partial<DefaultAdapter>, Partial<TextAreaDefaultAdapter> {
    setMinLength(length: number): void;
    notifyPressEnter(e: any): void;
    getRef(): HTMLInputElement;
    notifyHeightUpdate(e: any): void;
    focusInput(): void;
    isEventTarget(e: any): boolean
}

export default class TextAreaFoundation extends BaseFoundation<TextAreaAdapter> {
    static get textAreaDefaultAdapter() {
        return {
            notifyChange: noop,
            setValue: noop,
            toggleFocusing: noop,
            toggleHovering: noop,
            notifyFocus: noop,
            notifyBlur: noop,
            notifyKeyDown: noop,
            notifyEnterPress: noop
        };
    }

    compositionEnter: boolean = false;

    constructor(adapter: TextAreaAdapter) {
        super({
            ...TextAreaFoundation.textAreaDefaultAdapter,
            ...adapter
        });
    }

    destroy() { }

    handleValueChange(v: string) {
        this._adapter.setValue(v);
    }

    handleChange(value: string, e: any) {
        const { composition } = this._adapter.getProps();
        let nextValue = value;
        // When composition is enabled and in IME composing, only update internal state without triggering onChange
        // We still need to update internal state for both controlled and uncontrolled components,
        // so that the textarea can correctly display the composing text
        if (composition && this.compositionEnter) {
            this._adapter.setValue(nextValue);
            return;
        }
        if (!this.compositionEnter) {
            nextValue = this.getNextValue(nextValue);
        }
        this._changeValue(nextValue, e);
    }

    _changeValue = (value: any, e: any) => {
        if (!this._isControlledComponent()) {
            this._adapter.setValue(value);
        }
        this._adapter.notifyChange(value, e);
    }

    getNextValue = (value: any) => {
        const { maxLength, minLength, getValueLength } = this._adapter.getProps();
        if (!isFunction(getValueLength)) {
            return value;
        }
        if (maxLength || maxLength === 0) {
            return this.handleVisibleMaxLength(value);
        }
        if (minLength) {
            this.handleVisibleMinLength(value);
        }
        return value;
    }

    handleCompositionStart = (e) => {
        this.compositionEnter = true;
        this._adapter.notifyCompositionStart(e);
    }

    handleCompositionEnd = (e: any) => {
        const { composition } = this._adapter.getProps();
        const value = e.target.value;
        this.compositionEnter = false;
        this._adapter.notifyCompositionEnd(e);
        // When composition is enabled, trigger onChange after IME composition ends
        if (composition) {
            const nextValue = this.getNextValue(value);
            this._changeValue(nextValue, e);
            return;
        }
        const { getValueLength, maxLength, minLength } = this.getProps();
        if (!isFunction(getValueLength)) {
            return;
        }
        if (maxLength || maxLength === 0) {
            const nextValue = this.handleVisibleMaxLength(value);
            nextValue !== value && this._changeValue(nextValue, e);
        }
        if (minLength) {
            this.handleVisibleMinLength(value);
        }
    }
    
    handleCompositionUpdate = (e) => {
        this._adapter.notifyCompositionUpdate(e);
    }

    /**
     * Modify minLength to trigger browser check for minimum length
     * Controlled mode is not checked
     * @param {String} value
     */
    handleVisibleMinLength(value: string) {
        const { minLength, getValueLength } = this._adapter.getProps();
        const { minLength: stateMinLength } = this._adapter.getStates();
        if (isNumber(minLength) && minLength >= 0 && isFunction(getValueLength) && isString(value)) {
            const valueLength = getValueLength(value);
            if (valueLength < minLength) {
                const newMinLength = value.length + (minLength - valueLength);
                newMinLength !== stateMinLength && this._adapter.setMinLength(newMinLength);
            } else {
                stateMinLength !== minLength && this._adapter.setMinLength(minLength);
            }
        }
    }

    /**
     * Handle input emoji characters beyond maxLength
     * Controlled mode is not checked
     * @param {String} value
     */
    handleVisibleMaxLength(value: string) {
        const { maxLength, getValueLength } = this._adapter.getProps();
        if (isNumber(maxLength) && maxLength >= 0 && isString(value)) {
            if (isFunction(getValueLength)) {
                const valueLength = getValueLength(value);
                if (valueLength > maxLength) {
                    console.warn('[Semi TextArea] The input character is truncated because the input length exceeds the maximum length limit');
                    const truncatedValue = this.handleTruncateValue(value, maxLength);
                    return truncatedValue;
                }
            } else {
                if (value.length > maxLength) {
                    console.warn('[Semi TextArea] The input character is truncated because the input length exceeds the maximum length limit');
                    return value.slice(0, maxLength);
                }
            }
            return value;
        }
        return undefined;
    }

    /**
     * Truncate textarea values based on maximum length
     * @param {String} value
     * @param {Number} maxLength
     * @returns {String}
     */
    handleTruncateValue(value: string, maxLength: number) {
        const { getValueLength } = this._adapter.getProps();
        return truncateValue({ value, maxLength, getValueLength });
    }

    handleFocus(e: any) {
        const { value } = this.getStates();
        this._adapter.toggleFocusing(true);
        this._adapter.notifyFocus(value, e);
    }

    handleBlur(e: any) {
        const { value } = this.getStates();
        const { maxLength } = this.getProps();
        let realValue = value;
        if (maxLength) {
            // 如果设置了 maxLength，在中文输输入过程中，如果点击外部触发 blur，则拼音字符的所有内容会回显，
            // 该表现不符合 maxLength 规定，因此需要在 blur 的时候二次确认
            // 详情见 https://github.com/DouyinFE/semi-design/issues/2005
            // If maxLength is set, during the Chinese input process, if you click outside to trigger blur, 
            // all the contents of the Pinyin characters will be echoed.
            // This behavior does not meet the maxLength requirement, so we need to confirm twice when blurring。
            // For details, see https://github.com/DouyinFE/semi-design/issues/2005
            realValue = this.handleVisibleMaxLength(value);
            if (realValue !== value) {
                this._changeValue(realValue, e);
            }
        }
        this._adapter.toggleFocusing(false);
        this._adapter.notifyBlur(realValue, e);
    }

    handleKeyDown(e: any) {
        const { disabledEnterStartNewLine } = this.getProps();
        if (disabledEnterStartNewLine && e.key === 'Enter' && !e.shiftKey) {
            // Prevent default line wrapping behavior
            e.preventDefault(); 
        }
        this._adapter.notifyKeyDown(e);
        if (e.keyCode === 13) {
            this._adapter.notifyPressEnter(e);
        }
    }

    resizeTextarea = () => {
        const { height } = this.getStates();
        const { rows, autosize } = this.getProps();
        const node = this._adapter.getRef();
        const nodeSizingData = getSizingData(node);

        if (!nodeSizingData) {
            return;
        }

        const [minRows, maxRows] = autosize !== null && typeof autosize === 'object' ? [
            autosize?.minRows ?? rows,
            autosize?.maxRows
        ] : [rows];

        const newHeight = calculateNodeHeight(
            nodeSizingData,
            node.value || node.placeholder || 'x',
            minRows,
            maxRows
        );

        if (height !== newHeight) {
            this._adapter.notifyHeightUpdate(newHeight);
            node.style.height = `${newHeight}px`;
            return;
        }
    };

    // e: MouseEvent
    handleMouseEnter(e: any) {
        this._adapter.toggleHovering(true);
    }

    // e: MouseEvent
    handleMouseLeave(e: any) {
        this._adapter.toggleHovering(false);
    }

    getSemanticState() {
        const value = this.getState('value');
        return { value: value === null || value === undefined ? '' : String(value) };
    }

    isLocked(): boolean {
        const { disabled, readonly, readOnly } = this._adapter.getProps();
        return Boolean(disabled || readonly || readOnly);
    }

    _applyTextCommand(nextValue: string, checkMaxLength: boolean, createEvent?: (value: string) => any) {
        const { maxLength, getValueLength } = this._adapter.getProps();
        assertNotDisabled(this.isLocked(), 'TextArea is disabled or read-only.');
        if (checkMaxLength && typeof maxLength === 'number' && !isFunction(getValueLength) && nextValue.length > maxLength) {
            throw new Error(`TextArea value exceeds maxLength (${maxLength}).`);
        }
        const evt = createEvent ? createEvent(nextValue) : { target: { value: nextValue }, currentTarget: { value: nextValue } };
        this.handleChange(nextValue, evt);
    }

    setTextValue(rawValue: unknown, createEvent?: (value: string) => any) {
        const nextValue = rawValue === undefined || rawValue === null ? '' : String(rawValue);
        this._applyTextCommand(nextValue, true, createEvent);
    }

    clearTextValue(createEvent?: (value: string) => any) {
        this._applyTextCommand('', false, createEvent);
    }

    isAllowClear() {
        const { value, isFocus, isHover } = this._adapter.getStates();
        const { showClear } = this._adapter.getProps();
        const allowClear = value && showClear && !this.isLocked() && (isFocus || isHover);
        return allowClear;
    }

    handleClear(e) {
        const { readonly, readOnly } = this.getProps();
        if (readonly || readOnly) {
            return;
        }
        const { isFocus } = this.getStates();
        this._adapter.setState({ isFocus: false });
        if (!this._isControlledComponent('value')) {
            this._adapter.setValue('');
        }
        if (isFocus) {
            this._adapter.notifyBlur('', e);
        }
        this._adapter.notifyChange('', e);
        this._adapter.notifyClear(e);
        this.stopPropagation(e);
    }

    /**
     * trigger when click textarea wrapper
     * @param {Event} e
     */
    handleClick(e: any) {
        const { isFocus } = this._adapter.getStates();
        if (this.isLocked() || isFocus) {
            return;
        }
        // do not handle bubbling up events
        if (this._adapter.isEventTarget(e)) {
            this._adapter.focusInput();
            this._adapter.toggleFocusing(true);
        }
    }

    /**
     * trigger when click textarea counter
     * @param {Event} e
     */
    handleCounterClick(e: any) {
        const { isFocus } = this._adapter.getStates();
        if (this.isLocked() || isFocus) {
            return;
        }
        this._adapter.focusInput();
        this._adapter.toggleFocusing(true);
    }
}
