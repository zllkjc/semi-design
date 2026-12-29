
import { get } from 'lodash';

import BaseFoundation, { DefaultAdapter } from '../base/foundation';
import isPromise from '../utils/isPromise';
import { assertNotDisabled } from '../utils/command';

export interface PopconfirmAdapter<P = Record<string, any>, S = Record<string, any>> extends DefaultAdapter<P, S> {
    setVisible: (visible: boolean) => void;
    updateConfirmLoading: (loading: boolean) => void;
    updateCancelLoading: (loading: boolean) => void;
    notifyConfirm: (e: any) => Promise<any> | void;
    notifyCancel: (e: any) => Promise<any> | void;
    notifyVisibleChange: (visible: boolean) => void;
    notifyClickOutSide: (e: any) => void;
    focusCancelButton: () => void;
    focusOkButton: () => void;
    focusPrevFocusElement: () => void
}

export default class PopConfirmFoundation<P = Record<string, any>, S = Record<string, any>> extends BaseFoundation<PopconfirmAdapter<P, S>, P, S> {

    init(): void {}

    destroy(): void {}

    isOkDisabled(): boolean {
        const props = this._adapter.getProps() as any;
        const states = this._adapter.getStates() as any;
        return Boolean(
            props.disabled ||
            props.okButtonProps?.disabled ||
            props.okButtonProps?.loading ||
            states.confirmLoading
        );
    }

    isCancelDisabled(): boolean {
        const props = this._adapter.getProps() as any;
        const states = this._adapter.getStates() as any;
        return Boolean(
            props.disabled ||
            props.cancelButtonProps?.disabled ||
            props.cancelButtonProps?.loading ||
            states.cancelLoading
        );
    }

    getSemanticState() {
        const states = this._adapter.getStates() as any;
        return {
            open: Boolean(states.visible),
            ...(this.isOkDisabled() ? { okDisabled: true } : {}),
            ...(this.isCancelDisabled() ? { cancelDisabled: true } : {}),
        };
    }

    _runAction(notify: (e: any) => Promise<any> | void, updateLoading: (loading: boolean) => void, closeFirst: boolean, e: any): void {
        const maybePromise = notify(e) as Promise<any>;
        if (isPromise(maybePromise)) {
            updateLoading(true);
            maybePromise.then(
                () => {
                    if (closeFirst) {
                        this.handleVisibleChange(false);
                        updateLoading(false);
                    } else {
                        updateLoading(false);
                        this.handleVisibleChange(false);
                    }
                },
                () => {
                    updateLoading(false);
                }
            );
        } else {
            this.handleVisibleChange(false);
        }
    }

    confirmAction(event: any) {
        assertNotDisabled(this.isOkDisabled(), 'Popconfirm confirm button is disabled or loading.');
        const customOnClick = (this._adapter.getProps() as any).okButtonProps?.onClick;
        return typeof customOnClick === 'function' ? customOnClick(event) : this.handleConfirm(event);
    }

    cancelAction(event: any) {
        assertNotDisabled(this.isCancelDisabled(), 'Popconfirm cancel button is disabled or loading.');
        const customOnClick = (this._adapter.getProps() as any).cancelButtonProps?.onClick;
        return typeof customOnClick === 'function' ? customOnClick(event) : this.handleCancel(event);
    }

    handleCancel(e: any): void {
        this._runAction(ev => this._adapter.notifyCancel(ev), l => this._adapter.updateCancelLoading(l), true, e);
    }

    handleConfirm(e: any): void {
        this._runAction(ev => this._adapter.notifyConfirm(ev), l => this._adapter.updateConfirmLoading(l), false, e);
    }

    handleClickOutSide(e: any): void {
        this._adapter.notifyClickOutSide(e);
    }

    handleVisibleChange(visible: boolean): void {
        if (!this._isControlledComponent('visible')) {
            this._adapter.setVisible(visible);
        }
        if (visible) {
            this.handleFocusOperateButton();
        } else {
            this._adapter.focusPrevFocusElement();
        }
        this._adapter.notifyVisibleChange(visible);
    }

    handleFocusOperateButton() {
        const { cancelButtonProps, okButtonProps } = this._adapter.getProps() as any;
        if (get(cancelButtonProps, 'autoFocus') && !get(cancelButtonProps, 'disabled')) {
            this._adapter.focusCancelButton();
        } else if (get(okButtonProps, 'autoFocus') && !get(okButtonProps, 'disabled')) {
            this._adapter.focusOkButton();
        }
    }
}
