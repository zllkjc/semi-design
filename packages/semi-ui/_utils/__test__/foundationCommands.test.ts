import { resolveOptionByTarget, assertNotDisabled, toSerializable } from '@douyinfe/semi-foundation/utils/command';
import SliderFoundation from '@douyinfe/semi-foundation/slider/foundation';
import RatingFoundation from '@douyinfe/semi-foundation/rating/foundation';
import PinCodeFoundation from '@douyinfe/semi-foundation/pincode/foundation';
import PaginationFoundation from '@douyinfe/semi-foundation/pagination/foundation';
import CheckboxGroupFoundation from '@douyinfe/semi-foundation/checkbox/checkboxGroupFoundation';
import TagInputFoundation from '@douyinfe/semi-foundation/tagInput/foundation';
import PopConfirmFoundation from '@douyinfe/semi-foundation/popconfirm/popconfirmFoundation';
import InputFoundation from '@douyinfe/semi-foundation/input/foundation';

function createBaseAdapter<P extends Record<string, any>, S extends Record<string, any>>(props: P, state: S) {
    return {
        getContext: () => undefined,
        getContexts: () => ({}),
        getProp: (key: string) => props[key],
        getProps: () => props,
        getState: (key: string) => state[key],
        getStates: () => state,
        setState: (patch: Partial<S>) => Object.assign(state, patch),
        getCache: () => undefined,
        getCaches: () => ({}),
        setCache: () => {},
        stopPropagation: () => {},
        persistEvent: () => {},
    };
}

describe('Foundation shared semantic commands (framework-agnostic)', () => {
    it('resolveOptionByTarget prioritizes exact value and rejects ambiguous labels', () => {
        const opts = [
            { value: 'a', label: 'Same' },
            { value: 'b', label: 'Same' },
            { value: 'Same', label: 'Unique' },
        ];
        expect(resolveOptionByTarget(opts, 'Same', o => o.value, o => o.label, 'Option')?.label).toBe('Unique');
        expect(() => resolveOptionByTarget(opts, 'Unique', o => o.value, o => o.label, 'Option')).not.toThrow();
        expect(() => resolveOptionByTarget(opts, 'Missing', o => o.value, o => o.label, 'Option')).not.toThrow();
        expect(resolveOptionByTarget(opts, 'Missing', o => o.value, o => o.label, 'Option')).toBeUndefined();
        expect(() =>
            resolveOptionByTarget(
                [
                    { value: 1, label: 'Dup' },
                    { value: 2, label: 'Dup' },
                ],
                'Dup',
                o => o.value,
                o => o.label,
                'Option'
            )
        ).toThrow(/Ambiguous option label/);
        expect(() => assertNotDisabled(true, 'Control is disabled.')).toThrow('Control is disabled.');
    });

    it('SliderFoundation.snapValue and setValue handle step, marks, range sorting, and disabled guards', () => {
        const state: any = { currentValue: 0, min: 0, max: 100, disabled: false, focusPos: '' };
        const props: any = { min: 0, max: 100, step: null, marks: { 0: '0', 25: '25', 70: '70', 100: '100' }, range: false };
        const changes: any[] = [];
        const afterChanges: any[] = [];
        const slider = new SliderFoundation({
            ...createBaseAdapter(props, state),
            getSliderLengths: () => ({ sliderX: 0, sliderY: 0, sliderWidth: 100, sliderHeight: 100 }),
            getParentRect: () => undefined,
            getScrollParentVal: () => ({ scrollTop: 0, scrollLeft: 0 }),
            isEventFromHandle: () => false,
            getOverallVars: () => ({ dragging: [false, false] }),
            updateDisabled: d => (state.disabled = d),
            transNewPropsToState: () => {},
            notifyChange: v => changes.push(v),
            notifyAfterChange: v => afterChanges.push(v),
            notifyBlur: () => {},
            setDragging: () => {},
            updateCurrentValue: v => (state.currentValue = v),
            setOverallVars: () => {},
            getMinHandleEl: () => null as any,
            getMaxHandleEl: () => null as any,
            onHandleDown: () => {},
            onHandleMove: () => {},
            setEventDefault: () => {},
            setStateVal: () => {},
            onHandleEnter: () => {},
            onHandleLeave: () => {},
            onHandleUpBefore: () => {},
            onHandleUpAfter: () => {},
            unSubscribeEventListener: () => {},
            checkAndUpdateIsInRenderTreeState: () => true,
        });

        expect(slider.snapValue(62)).toBe(70);
        // Same snap rule applies to pointer-to-value conversion.
        expect(slider.transPosToValue(62, true)).toBe(70);
        slider.setValue(62);
        expect(state.currentValue).toBe(70);
        expect(changes).toEqual([70]);
        expect(afterChanges).toEqual([70]);

        props.disabled = true;
        expect(() => slider.setValue(25)).toThrow(/disabled/i);
    });

    it('TagInputFoundation enforces maxLength, allowDuplicates, and max/onExceed across addTag and setTags', () => {
        const exceeded: string[][] = [];
        const inputExceeded: string[] = [];
        const changes: string[][] = [];
        const added: string[][] = [];
        const state: any = { tagsArray: ['alpha'], inputValue: '' };
        const props: any = {
            disabled: false,
            max: 2,
            maxLength: 5,
            allowDuplicates: false,
            onExceed: (v: string[]) => exceeded.push(v),
            onInputExceed: (v: string) => inputExceeded.push(v),
        };
        const foundation = new TagInputFoundation({
            ...createBaseAdapter(props, state),
            setInputValue: v => (state.inputValue = v),
            setTagsArray: v => (state.tagsArray = v),
            setFocusing: () => {},
            toggleFocusing: () => {},
            setHovering: () => {},
            setActive: () => {},
            setEntering: () => {},
            getClickOutsideHandler: () => null,
            registerClickOutsideHandler: () => {},
            unregisterClickOutsideHandler: () => {},
            notifyBlur: () => {},
            notifyFocus: () => {},
            notifyInputChange: () => {},
            notifyTagChange: v => changes.push(v),
            notifyTagAdd: v => added.push(v),
            notifyTagRemove: () => {},
            notifyKeyDown: () => {},
        });

        expect(() => foundation.addTag('alpha')).toThrow(/Duplicate/);
        expect(() => foundation.addTag('toolong')).toThrow(/maxLength/);
        expect(inputExceeded).toEqual(['toolong']);

        foundation.addTag('beta');
        expect(state.tagsArray).toEqual(['alpha', 'beta']);
        expect(added).toEqual([['beta']]);
        expect(changes).toEqual([['alpha', 'beta']]);

        expect(() => foundation.addTag('gamma')).toThrow(/more than 2/);
        expect(exceeded).toEqual([['alpha', 'beta', 'gamma']]);
        expect(() => foundation.setTags(['a', 'b', 'c'])).toThrow(/more than 2/);
    });

    it('CheckboxGroupFoundation prevents removing pre-selected disabled items and adding disabled items', () => {
        const state: any = { value: ['locked'] };
        const props: any = { disabled: false };
        const changes: any[] = [];
        const foundation = new CheckboxGroupFoundation({
            ...createBaseAdapter(props, state),
            updateGroupValue: v => (state.value = v),
            notifyChange: v => changes.push(v),
        });
        const items = [
            { value: 'locked', label: 'Locked', disabled: true },
            { value: 'off', label: 'Off', disabled: true },
            { value: 'free', label: 'Free' },
        ];
        expect(() => foundation.setSelectedValues(items, ['free'])).toThrow(/cannot be unchecked/);
        expect(() => foundation.setSelectedValues(items, ['locked', 'off'])).toThrow(/disabled/);
        foundation.setSelectedValues(items, ['locked', 'free']);
        expect(state.value).toEqual(['locked', 'free']);
        expect(changes).toEqual([['locked', 'free']]);
    });

    it('Rating, PinCode, Pagination, Popconfirm, and Input foundations enforce rules without DOM', () => {
        const ratingState: any = { value: 3 };
        const rating = new RatingFoundation({
            ...createBaseAdapter({ count: 5, allowHalf: true, allowClear: false, disabled: false }, ratingState),
            focus: () => {},
            getStarDOM: () => null as any,
            notifyHoverChange: () => {},
            updateValue: v => (ratingState.value = v),
            clearValue: () => {},
            notifyFocus: () => {},
            notifyBlur: () => {},
            notifyKeyDown: () => {},
            setEmptyStarFocusVisible: () => {},
        });
        expect(() => rating.setScore(0)).toThrow(/allowClear/);
        expect(rating.normalizeScore(3.7)).toBe(3.5);
        rating.setScore(3.7);
        expect(ratingState.value).toBe(3.5);

        const pinState: any = { valueList: [], currentActiveIndex: 0 };
        const pinChanges: string[] = [];
        const pinComplete: string[] = [];
        const pin = new PinCodeFoundation({
            ...createBaseAdapter(
                { count: 4, format: 'number', disabled: false, onComplete: (v: string) => pinComplete.push(v) },
                pinState
            ),
            onCurrentActiveIndexChange: () => {},
            notifyValueChange: v => pinChanges.push(v.join('')),
            changeSpecificInputFocusState: () => {},
            updateValueList: v => (pinState.valueList = v),
        });
        expect(() => pin.setCode('12a4')).toThrow(/Invalid PinCode character/);
        expect(() => pin.setCode('12345')).toThrow(/at most 4/);
        pin.setCode('1234');
        expect(pinChanges).toEqual(['1234']);
        expect(pinComplete).toEqual(['1234']);

        const pageState: any = { currentPage: 1, pageSize: 10, total: 25 };
        const page = new PaginationFoundation({
            ...createBaseAdapter({ disabled: false, pageSizeOpts: [10, 20] }, pageState),
            setPageList: () => {},
            setDisabled: () => {},
            updateTotal: v => (pageState.total = v),
            updatePageSize: v => (pageState.pageSize = v),
            updateQuickJumpPage: () => {},
            updateAllPageNumbers: () => {},
            setCurrentPage: v => (pageState.currentPage = v),
            registerKeyDownHandler: () => {},
            unregisterKeyDownHandler: () => {},
            notifyPageChange: () => {},
            notifyPageSizeChange: () => {},
            notifyChange: () => {},
        });
        expect(() => page.setPage(4)).toThrow(/Invalid page/);
        expect(() => page.setPageSize(15)).toThrow(/allowed: 10, 20/);
        page.setPage(2);
        expect(pageState.currentPage).toBe(2);

        const customOk = () => 'custom-ok';
        const pop = new PopConfirmFoundation({
            ...createBaseAdapter({ disabled: false, okButtonProps: { disabled: false, onClick: customOk } }, { confirmLoading: false, cancelLoading: false }),
            setVisible: () => {},
            updateConfirmLoading: () => {},
            updateCancelLoading: () => {},
            notifyConfirm: () => {},
            notifyCancel: () => {},
            notifyVisibleChange: () => {},
            notifyClickOutSide: () => {},
            focusCancelButton: () => {},
            focusOkButton: () => {},
            focusPrevFocusElement: () => {},
        });
        expect(pop.confirmAction({})).toBe('custom-ok');

        const inputState: any = { value: '' };
        const input = new InputFoundation({
            ...createBaseAdapter({ type: 'text', maxLength: 3, disabled: false, readOnly: false }, inputState),
            setMinLength: () => {},
            notifyClear: () => {},
            notifyBlur: () => {},
            setEyeClosed: () => {},
            toggleFocusing: () => {},
            focusInput: () => {},
            notifyFocus: () => {},
            notifyInput: () => {},
            notifyKeyDown: () => {},
            notifyKeyUp: () => {},
            notifyKeyPress: () => {},
            notifyEnterPress: () => {},
            notifyCompositionStart: () => {},
            notifyCompositionEnd: () => {},
            notifyCompositionUpdate: () => {},
            isEventTarget: () => false,
            setValue: v => (inputState.value = v),
            notifyChange: () => {},
        });
        expect(() => input.setTextValue('abcd')).toThrow(/maxLength/);
        input.setTextValue('abc');
        expect(inputState.value).toBe('abc');
        expect(input.getSemanticState()).toEqual({ value: 'abc' });
        expect(pop.getSemanticState()).toEqual({ open: false });
        expect(toSerializable({ a: 1, _internal: 2, fn: () => {}, reactEl: { $$typeof: Symbol.for('react.element') } })).toEqual({ a: 1 });
    });
});
