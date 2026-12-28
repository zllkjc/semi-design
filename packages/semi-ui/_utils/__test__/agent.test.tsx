import React, { useState } from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { createTools } from '@ui-connect/core/bridge';
import {
    Button,
    Cascader,
    Checkbox,
    CheckboxGroup,
    DatePicker,
    Descriptions,
    Dropdown,
    Form,
    Input,
    InputNumber,
    List,
    Modal,
    Popconfirm,
    Radio,
    RadioGroup,
    Rating,
    Select,
    SideSheet,
    Slider,
    Switch,
    Table,
    Tabs,
    TagInput,
    TextArea,
    TimePicker,
    Tooltip,
    Transfer,
    Tree,
    TreeSelect,
} from '../../index';

interface SnapshotNode {
    ref: string;
    type: string;
    label?: string;
    row?: string;
    state?: Record<string, unknown>;
    errors?: string[];
    masked?: boolean;
    confirm?: string;
    actions: string[];
    children?: SnapshotNode[]
}

interface ActResult {
    ok?: boolean;
    status?: string;
    toolExecuted?: boolean;
    changes?: Array<{ ref: string; key: string; value: unknown }>;
    error?: { message: string; code?: string }
}

interface ActStep {
    ref: string;
    action: string;
    args?: Record<string, unknown>
}

function flattenNodes(nodes: SnapshotNode[]): SnapshotNode[] {
    const out: SnapshotNode[] = [];
    const walk = (list: SnapshotNode[]) => {
        for (const item of list) {
            out.push(item);
            if (item.children) {
                walk(item.children);
            }
        }
    };
    walk(nodes);
    return out;
}

function createBridgeHelpers(options?: Parameters<typeof createTools>[0]) {
    const toolset = createTools(options);
    const byName = Object.fromEntries(toolset.tools.map(tool => [tool.name, tool]));
    const runAct = async (ref: string, action: string, args?: Record<string, unknown>) => {
        let result!: ActResult;
        await act(async () => {
            result = (await byName.ui_act.execute({
                ref,
                action,
                ...(args ? { args } : {}),
            })) as ActResult;
        });
        return result;
    };
    return {
        dispose: toolset.dispose,
        snapshot: async () => (await byName.ui_snapshot.execute({})) as { components: SnapshotNode[] },
        query: async (input: Record<string, unknown>) =>
            (await byName.ui_query.execute(input)) as { components: Array<Record<string, unknown>> },
        actRaw: (input: Record<string, unknown>) =>
            byName.ui_act.execute(input) as Promise<Record<string, unknown>>,
        act: runAct,
        /**
         * Simulates multi-step `ui_act.steps` sequentially against `@ui-connect/core@0.2.0`
         * (whose published schema currently accepts a single `{ ref, action, args }` per call),
         * refreshing state snapshot between steps.
         */
        runSteps: async (steps: ActStep[]) => {
            const results: ActResult[] = [];
            const snapshots: SnapshotNode[][] = [];
            for (const step of steps) {
                results.push(await runAct(step.ref, step.action, step.args));
                const nextSnap = (await byName.ui_snapshot.execute({})) as { components: SnapshotNode[] };
                snapshots.push(flattenNodes(nextSnap.components));
            }
            return { results, snapshots };
        },
    };
}

describe('Semi UI @ui-connect/core low-intrusive atomic agent contract', () => {
    afterEach(() => {
        cleanup();
    });

    it('supports ui_snapshot, ui_query, and controlled ui_act round-trip with atomic Select.select', async () => {
        const submitted: Array<{ name: string; role: string }> = [];

        function ControlledDemo() {
            const [name, setName] = useState('Alice');
            const [role, setRole] = useState('viewer');
            return (
                <div>
                    <Input aria-label="Member Name" value={name} onChange={value => setName(value)} />
                    <Select
                        aria-label="Member Role"
                        value={role}
                        onChange={value => setRole(String(value))}
                        optionList={[
                            { value: 'viewer', label: 'Viewer' },
                            { value: 'admin', label: 'Admin' },
                        ]}
                    />
                    <Button onClick={() => submitted.push({ name, role })}>Save Member</Button>
                </div>
            );
        }

        const bridge = createBridgeHelpers();
        try {
            render(<ControlledDemo />);
            const all = flattenNodes((await bridge.snapshot()).components);
            const nameInput = all.find(node => node.type === 'input' && node.label === 'Member Name');
            const roleSelect = all.find(node => node.type === 'select' && node.label === 'Member Role');
            const saveBtn = all.find(node => node.type === 'button' && node.label === 'Save Member');

            expect(nameInput).toBeDefined();
            expect(roleSelect).toBeDefined();
            expect(saveBtn).toBeDefined();
            expect(roleSelect?.actions.some(a => a.startsWith('select'))).toBe(true);
            expect(roleSelect?.actions.some(a => a.startsWith('setValue'))).toBe(false);
            if (!nameInput || !roleSelect || !saveBtn) {
                throw new Error('Expected controlled inputs and button to be registered');
            }

            const detail = await bridge.query({ ref: roleSelect.ref });
            expect(detail.components[0]?.items).toEqual([
                { value: 'viewer', label: 'Viewer' },
                { value: 'admin', label: 'Admin' },
            ]);

            expect((await bridge.act(nameInput.ref, 'setValue', { value: 'Bob' })).ok).toBe(true);
            expect((await bridge.act(roleSelect.ref, 'select', { value: 'admin' })).ok).toBe(true);
            expect((await bridge.act(saveBtn.ref, 'click')).ok).toBe(true);
            expect(submitted).toEqual([{ name: 'Bob', role: 'admin' }]);
        } finally {
            bridge.dispose();
        }
    });

    it('exposes only atomic toggle on Switch and Checkbox via native DOM clicks', async () => {
        const switchValues: boolean[] = [];
        const checkboxValues: boolean[] = [];
        const bridge = createBridgeHelpers();
        try {
            render(
                <div>
                    <Switch aria-label="Email Alerts" defaultChecked={false} onChange={checked => switchValues.push(checked)} />
                    <Checkbox defaultChecked={false} onChange={e => checkboxValues.push(Boolean(e.target.checked))}>
                        Accept Terms
                    </Checkbox>
                </div>
            );
            const all = flattenNodes((await bridge.snapshot()).components);
            const sw = all.find(n => n.type === 'switch' && n.label === 'Email Alerts');
            const cb = all.find(n => n.type === 'checkbox' && n.label === 'Accept Terms');
            expect(sw?.actions).toEqual(['toggle']);
            expect(cb?.actions).toEqual(['toggle']);
            if (!sw || !cb) {
                throw new Error('Expected Switch and Checkbox');
            }

            await bridge.runSteps([
                { ref: sw.ref, action: 'toggle' },
                { ref: cb.ref, action: 'toggle' },
            ]);
            expect(switchValues).toEqual([true]);
            expect(checkboxValues).toEqual([true]);
        } finally {
            bridge.dispose();
        }
    });

    it('reports INVALID_INPUT for raw steps payload on @ui-connect/core@0.2.0 while sequential steps work', async () => {
        const bridge = createBridgeHelpers();
        try {
            render(
                <CheckboxGroup
                    aria-label="Topics"
                    defaultValue={['a']}
                    options={[
                        { label: 'Alpha', value: 'a' },
                        { label: 'Beta', value: 'b' },
                        { label: 'Gamma', value: 'c' },
                    ]}
                />
            );
            const group = flattenNodes((await bridge.snapshot()).components).find(
                n => n.type === 'checkbox-group' && n.label === 'Topics'
            );
            expect(group?.actions.some(a => a.startsWith('toggle'))).toBe(true);
            expect(group?.actions.some(a => a.startsWith('setValue'))).toBe(false);
            if (!group) {
                throw new Error('Expected CheckboxGroup');
            }

            // @ui-connect/core@0.2.0 published ui_act schema rejects native `steps` (additionalProperties: false).
            await expect(
                bridge.actRaw({
                    steps: [
                        { ref: group.ref, action: 'toggle', args: { value: 'b' } },
                        { ref: group.ref, action: 'toggle', args: { value: 'c' } },
                    ],
                })
            ).rejects.toThrow(/required|not allowed/i);

            // Executing atomic toggles sequentially refreshes state after each step.
            const { results, snapshots } = await bridge.runSteps([
                { ref: group.ref, action: 'toggle', args: { value: 'b' } },
                { ref: group.ref, action: 'toggle', args: { value: 'c' } },
                { ref: group.ref, action: 'toggle', args: { value: 'a' } },
            ]);
            expect(results.every(r => r.ok)).toBe(true);
            expect(snapshots[0].find(n => n.ref === group.ref)?.state?.value).toEqual(['a', 'b']);
            expect(snapshots[1].find(n => n.ref === group.ref)?.state?.value).toEqual(['a', 'b', 'c']);
            expect(snapshots[2].find(n => n.ref === group.ref)?.state?.value).toEqual(['b', 'c']);
        } finally {
            bridge.dispose();
        }
    });

    it('derives Form labels and validation errors via standard W3C ARIA attributes', async () => {
        const bridge = createBridgeHelpers();
        try {
            render(
                <Form aria-label="Profile Form">
                    <Form.Input
                        field="email"
                        label="Work Email"
                        rules={[{ required: true, message: 'Work email is required' }]}
                    />
                    <Form.Rating field="score" label="Satisfaction" initValue={3} />
                </Form>
            );
            const all1 = flattenNodes((await bridge.snapshot()).components);
            const form = all1.find(node => node.type === 'form');
            const rating = all1.find(node => node.type === 'rating');

            expect(form).toBeDefined();
            expect(rating?.label).toBe('Satisfaction');
            if (!form) {
                throw new Error('Expected Form to be registered');
            }

            await expect(bridge.act(form.ref, 'submit')).rejects.toThrow(/validation failed/i);

            const emailInput = flattenNodes((await bridge.snapshot()).components).find(
                node => node.type === 'input' && node.label === 'Work Email'
            );
            expect(emailInput?.errors).toContain('Work email is required');
        } finally {
            bridge.dispose();
        }
    });

    it('derives Table column headers and row context for inline controls', async () => {
        const bridge = createBridgeHelpers();
        try {
            render(
                <Table
                    pagination={false}
                    columns={[
                        { title: 'Channel', dataIndex: 'name' },
                        { title: 'Status', dataIndex: 'enabled', render: (value: boolean) => <Switch checked={value} /> },
                        { title: 'Weight', dataIndex: 'weight', render: (value: number) => <InputNumber value={value} /> },
                    ]}
                    dataSource={[{ key: '1', name: 'OpenAI', enabled: true, weight: 10 }]}
                />
            );
            const all = flattenNodes((await bridge.snapshot()).components);
            const rowSwitch = all.find(node => node.type === 'switch');
            const rowWeight = all.find(node => node.type === 'input-number');
            expect(rowSwitch?.label).toBe('Status');
            expect(rowSwitch?.row).toBe('OpenAI');
            expect(rowWeight?.label).toBe('Weight');
            expect(rowWeight?.row).toBe('OpenAI');
        } finally {
            bridge.dispose();
        }
    });

    it('handles Portal overlays for Modal masking and Dropdown item selection', async () => {
        let picked = '';
        const bridge = createBridgeHelpers();
        try {
            const { rerender } = render(
                <div>
                    <Button>Background Action</Button>
                    <Modal visible title="Confirm Delete" okType="danger" motion={false}>
                        <div>Delete this record?</div>
                    </Modal>
                </div>
            );
            const modalNodes = flattenNodes((await bridge.snapshot()).components);
            const modal = modalNodes.find(node => node.type === 'modal');
            const bgButton = modalNodes.find(node => node.type === 'button' && node.label === 'Background Action');
            expect(modal?.label).toBe('Confirm Delete');
            expect(bgButton?.masked).toBe(true);
            if (!bgButton) {
                throw new Error('Expected background button to be registered');
            }
            await expect(bridge.act(bgButton.ref, 'click')).rejects.toThrow();

            rerender(
                <Dropdown
                    visible
                    trigger="custom"
                    motion={false}
                    menu={[
                        { node: 'item', name: 'Export CSV', onClick: () => { picked = 'csv'; } },
                        { node: 'item', name: 'Archive', onClick: () => { picked = 'archive'; } },
                    ]}
                >
                    <Button>More Actions</Button>
                </Dropdown>
            );

            const ddNodes = flattenNodes((await bridge.snapshot()).components);
            const exportItem = ddNodes.find(node => node.type === 'menu-item' && node.label === 'Export CSV');
            expect(ddNodes.find(node => node.type === 'dropdown')).toBeDefined();
            expect(exportItem).toBeDefined();
            expect(ddNodes.some(node => node.type === 'button' && node.label === 'More Actions')).toBe(true);
            if (!exportItem) {
                throw new Error('Expected Dropdown menu item to be registered');
            }
            expect((await bridge.act(exportItem.ref, 'click')).ok).toBe(true);
            expect(picked).toBe('csv');
        } finally {
            bridge.dispose();
        }
    });

    it('preserves external refs and Tooltip trigger wrapping without regressions', async () => {
        const buttonRef = React.createRef<Button>();
        const inputRef = React.createRef<HTMLInputElement>();
        let clicked = false;

        const bridge = createBridgeHelpers();
        try {
            render(
                <div>
                    <Tooltip content="Save tip">
                        <Button ref={buttonRef} onClick={() => { clicked = true; }}>Save</Button>
                    </Tooltip>
                    <Input ref={inputRef} aria-label="Alias" defaultValue="semi" />
                </div>
            );
            expect(buttonRef.current).toBeTruthy();
            expect(inputRef.current).toBeInstanceOf(HTMLInputElement);

            const saveBtn = flattenNodes((await bridge.snapshot()).components).find(
                node => node.type === 'button' && node.label === 'Save'
            );
            if (!saveBtn) {
                throw new Error('Expected Save button');
            }
            expect((await bridge.act(saveBtn.ref, 'click')).ok).toBe(true);
            expect(clicked).toBe(true);
        } finally {
            bridge.dispose();
        }
    });

    it('redacts password inputs and honors ancestor or direct data-agent-secret on normal Inputs', async () => {
        const bridge = createBridgeHelpers();
        try {
            const { container } = render(
                <div>
                    <Input aria-label="Password Mode" mode="password" defaultValue="pw123" />
                    <Input aria-label="Password Type" type="password" defaultValue="pw456" />
                    <div data-agent-secret="true">
                        <Input aria-label="API Key" defaultValue="sk_live_abc" />
                    </div>
                    <Input aria-label="Access Token" data-agent-secret="true" prefix="sk_" defaultValue="tok_xyz" />
                    <Input aria-label="Nullable Secret" data-agent-secret={null as unknown as string} defaultValue="visible-null" />
                    <Input aria-label="False Secret" data-agent-secret="false" defaultValue="visible-false" />
                    <Input aria-label="Display Name" defaultValue="Alice" />
                </div>
            );
            const accessTokenWrapper = container.querySelector('input[aria-label="Access Token"]')?.closest('.semi-input-wrapper');
            expect(accessTokenWrapper?.hasAttribute('data-agent-secret')).toBe(true);
            const falseSecretInput = container.querySelector('input[aria-label="False Secret"]');
            expect(falseSecretInput?.hasAttribute('data-agent-secret')).toBe(false);
            expect(falseSecretInput?.closest('.semi-input-wrapper')?.hasAttribute('data-agent-secret')).toBe(false);

            const all = flattenNodes((await bridge.snapshot()).components);
            const byLabel = (label: string) => all.find(node => node.type === 'input' && node.label === label);
            expect(byLabel('Password Mode')?.state?.value).toBe('[redacted]');
            expect(byLabel('Password Type')?.state?.value).toBe('[redacted]');
            expect(byLabel('API Key')?.state?.value).toBe('[redacted]');
            expect(byLabel('Access Token')?.state?.value).toBe('[redacted]');
            expect(byLabel('Nullable Secret')?.state?.value).toBe('visible-null');
            expect(byLabel('False Secret')?.state?.value).toBe('visible-false');
            expect(byLabel('Display Name')?.state?.value).toBe('Alice');
        } finally {
            bridge.dispose();
        }
    });

    it('keeps Table, List, and Descriptions counts without exposing raw dataSource records or render side effects', async () => {
        let valueRenderCalls = 0;
        const bridge = createBridgeHelpers();
        try {
            render(
                <div>
                    <Table
                        pagination={false}
                        columns={[
                            { title: 'Customer', dataIndex: 'name' },
                            { title: 'Phone', dataIndex: 'phone', render: () => '138****5678' },
                        ]}
                        dataSource={[{ key: '1', name: 'Alice', phone: '13812345678', internalRiskScore: 'HIGH_SECRET_99' }]}
                    />
                    <List
                        header="Recent Orders"
                        dataSource={[{ id: 'ord-1', title: 'Order #1', secretNote: 'DO_NOT_EXPOSE_LIST_FIELD' }]}
                        renderItem={item => <List.Item main={item.title} />}
                    />
                    <Descriptions
                        data={[
                            {
                                key: 'API Secret',
                                value: () => {
                                    valueRenderCalls += 1;
                                    return <span data-agent-secret="true">sk_desc_secret_999</span>;
                                },
                            },
                            { key: 'Env', value: 'production' },
                        ]}
                    />
                </div>
            );
            const before = valueRenderCalls;
            const snap = await bridge.snapshot();
            const serialized = JSON.stringify(snap);
            expect(serialized).not.toContain('13812345678');
            expect(serialized).not.toContain('HIGH_SECRET_99');
            expect(serialized).not.toContain('DO_NOT_EXPOSE_LIST_FIELD');
            expect(serialized).not.toContain('sk_desc_secret_999');
            expect(valueRenderCalls).toBe(before);

            const all = flattenNodes(snap.components);
            const table = all.find(n => n.type === 'table');
            const recentList = all.find(n => n.type === 'list' && n.label === 'Recent Orders');
            const descriptions = all.find(n => n.type === 'descriptions');
            expect(table?.state).toEqual({ rowCount: 1 });
            expect(recentList?.state).toEqual({ count: 1, loading: false });
            expect(descriptions?.state).toEqual({ count: 2 });
            if (!table || !recentList || !descriptions) {
                throw new Error('Expected Table, List, and Descriptions');
            }
            expect((await bridge.query({ ref: table.ref })).components[0]?.items).toBeUndefined();
            expect((await bridge.query({ ref: recentList.ref })).components[0]?.items).toBeUndefined();
            expect((await bridge.query({ ref: descriptions.ref })).components[0]?.items).toBeUndefined();
            expect(valueRenderCalls).toBe(before);
        } finally {
            bridge.dispose();
        }
    });

    it('honors explicit data-agent-confirm on Dropdown items without forcing confirm on all danger items', async () => {
        const triggered: string[] = [];
        const confirmMessages: string[] = [];
        let allowConfirm = false;
        const bridge = createBridgeHelpers({
            confirm: ({ message }) => {
                confirmMessages.push(message);
                return allowConfirm;
            },
        });
        try {
            render(
                <div>
                    <Dropdown
                        visible
                        trigger="custom"
                        motion={false}
                        render={
                            <Dropdown.Menu>
                                <Dropdown.Item type="danger" onClick={() => { triggered.push('clear-draft'); }}>Clear Draft</Dropdown.Item>
                                <Dropdown.Item type="danger" data-agent-confirm="Confirm deleting this order?" onClick={() => { triggered.push('delete-order'); }}>Delete Order</Dropdown.Item>
                            </Dropdown.Menu>
                        }
                    >
                        <Button>Row Actions</Button>
                    </Dropdown>
                    <Dropdown
                        visible
                        trigger="custom"
                        motion={false}
                        menu={[{ node: 'item', name: 'Purge Cache', active: true, 'data-agent-confirm': 'Confirm purging cache?', onClick: () => { triggered.push('purge-cache'); } }]}
                    >
                        <Button>System Actions</Button>
                    </Dropdown>
                </div>
            );
            const all = flattenNodes((await bridge.snapshot()).components);
            const clearDraft = all.find(n => n.type === 'menu-item' && n.label === 'Clear Draft');
            const deleteOrder = all.find(n => n.type === 'menu-item' && n.label === 'Delete Order');
            const purgeCache = all.find(n => n.type === 'menu-item' && n.label === 'Purge Cache');
            expect(clearDraft?.confirm).toBeUndefined();
            expect(deleteOrder?.confirm).toBe('Confirm deleting this order?');
            expect(purgeCache?.confirm).toBe('Confirm purging cache?');
            if (!clearDraft || !deleteOrder || !purgeCache) {
                throw new Error('Expected Dropdown menu items');
            }

            expect((await bridge.act(clearDraft.ref, 'click')).ok).toBe(true);
            expect(confirmMessages).toEqual([]);
            expect((await bridge.act(deleteOrder.ref, 'click'))).toMatchObject({ status: 'rejected', toolExecuted: false });
            allowConfirm = true;
            expect((await bridge.act(deleteOrder.ref, 'click')).ok).toBe(true);
            expect((await bridge.act(purgeCache.ref, 'click')).ok).toBe(true);
            expect(triggered).toEqual(['clear-draft', 'delete-order', 'purge-cache']);
        } finally {
            bridge.dispose();
        }
    });

    it('keeps nested Dropdown submenu items unmasked and clickable inside an open Modal', async () => {
        let nestedPicked = false;
        const bridge = createBridgeHelpers();
        try {
            render(
                <Modal visible title="Settings Modal" motion={false}>
                    <Dropdown
                        visible
                        trigger="custom"
                        motion={false}
                        render={
                            <Dropdown.Menu>
                                <Dropdown
                                    visible
                                    trigger="custom"
                                    motion={false}
                                    position="rightTop"
                                    render={
                                        <Dropdown.Menu>
                                            <Dropdown.Item onClick={() => { nestedPicked = true; }}>Deep Action</Dropdown.Item>
                                        </Dropdown.Menu>
                                    }
                                >
                                    <Dropdown.Item>More Submenu</Dropdown.Item>
                                </Dropdown>
                            </Dropdown.Menu>
                        }
                    >
                        <Button>Open Nested</Button>
                    </Dropdown>
                </Modal>
            );
            const deepItem = flattenNodes((await bridge.snapshot()).components).find(
                n => n.type === 'menu-item' && n.label === 'Deep Action'
            );
            expect(deepItem?.masked).toBeUndefined();
            if (!deepItem) {
                throw new Error('Expected Deep Action');
            }
            expect((await bridge.act(deepItem.ref, 'click')).ok).toBe(true);
            expect(nestedPicked).toBe(true);
        } finally {
            bridge.dispose();
        }
    });

    it('blocks Popconfirm ok when disabled and honors custom ok/cancel button onClick overrides', async () => {
        let confirmCustom = 0;
        let cancelCustom = 0;
        let confirmDefault = 0;
        let cancelDefault = 0;
        let confirmPrompts = 0;
        let resolveConfirm: ((approved: boolean) => void) | undefined;

        const bridge = createBridgeHelpers({
            confirm: () => {
                confirmPrompts += 1;
                return new Promise<boolean>(resolve => { resolveConfirm = resolve; });
            },
        });
        try {
            const { rerender } = render(
                <Popconfirm
                    visible
                    trigger="custom"
                    motion={false}
                    title="Delete cluster?"
                    okButtonProps={{ disabled: true }}
                    onConfirm={() => { confirmDefault += 1; }}
                >
                    <Button>Delete Cluster</Button>
                </Popconfirm>
            );
            const disabledPop = flattenNodes((await bridge.snapshot()).components).find(n => n.type === 'popconfirm');
            expect(disabledPop?.state?.okDisabled).toBe(true);
            expect(disabledPop?.actions).not.toContain('ok');
            if (!disabledPop) {
                throw new Error('Expected Popconfirm');
            }
            await expect(bridge.act(disabledPop.ref, 'ok')).rejects.toThrow();
            expect(confirmPrompts).toBe(0);

            rerender(
                <Popconfirm
                    visible
                    trigger="custom"
                    motion={false}
                    title="Delete cluster?"
                    onConfirm={() => { confirmDefault += 1; }}
                    onCancel={() => { cancelDefault += 1; }}
                    okButtonProps={{ onClick: () => { confirmCustom += 1; } }}
                    cancelButtonProps={{ onClick: () => { cancelCustom += 1; } }}
                >
                    <Button>Delete Cluster</Button>
                </Popconfirm>
            );
            const enabledPop = flattenNodes((await bridge.snapshot()).components).find(n => n.type === 'popconfirm');
            if (!enabledPop) {
                throw new Error('Expected enabled Popconfirm');
            }
            const okPromise = bridge.actRaw({ ref: enabledPop.ref, action: 'ok' });
            await new Promise(resolve => setTimeout(resolve, 0));
            await act(async () => {
                resolveConfirm?.(true);
                expect(((await okPromise) as ActResult).ok).toBe(true);
            });
            expect(confirmCustom).toBe(1);
            expect(confirmDefault).toBe(0);

            expect((await bridge.act(enabledPop.ref, 'cancel')).ok).toBe(true);
            expect(cancelCustom).toBe(1);
            expect(cancelDefault).toBe(0);
        } finally {
            bridge.dispose();
        }
    });

    it('awaits async Form validation, enforces native HTML constraints, and redacts secret field errors', async () => {
        let shouldPass = false;
        const submitted: Array<Record<string, unknown>> = [];
        const failed: Array<Record<string, unknown>> = [];

        const bridge = createBridgeHelpers();
        try {
            const { rerender } = render(
                <Form
                    aria-label="Secret Key Form"
                    onSubmit={values => { submitted.push(values as Record<string, unknown>); }}
                    onSubmitFail={errors => { failed.push(errors as Record<string, unknown>); }}
                >
                    <input aria-label="Native Required" required defaultValue="" />
                    <Form.Input
                        field="apiKey"
                        label="API Key"
                        data-agent-secret="true"
                        initValue="sk_live_999"
                        validate={async (val: string) => {
                            await new Promise(resolve => setTimeout(resolve, 15));
                            return shouldPass ? '' : `Key ${val} is rejected`;
                        }}
                    />
                </Form>
            );
            const form = flattenNodes((await bridge.snapshot()).components).find(n => n.type === 'form');
            if (!form) {
                throw new Error('Expected Form');
            }
            await expect(bridge.act(form.ref, 'submit')).rejects.toThrow(/validation failed/i);

            rerender(
                <Form
                    aria-label="Secret Key Form"
                    onSubmit={values => { submitted.push(values as Record<string, unknown>); }}
                    onSubmitFail={errors => { failed.push(errors as Record<string, unknown>); }}
                >
                    <input aria-label="Native Required" required defaultValue="ok" />
                    <Form.Input
                        field="apiKey"
                        label="API Key"
                        data-agent-secret="true"
                        initValue="sk_live_999"
                        validate={async (val: string) => {
                            await new Promise(resolve => setTimeout(resolve, 15));
                            return shouldPass ? '' : `Key ${val} is rejected`;
                        }}
                    />
                </Form>
            );
            await expect(bridge.act(form.ref, 'submit')).rejects.toThrow(/validation failed/i);
            expect(submitted).toHaveLength(0);
            expect(failed).toHaveLength(1);

            const snapAfterFail = await bridge.snapshot();
            expect(JSON.stringify(snapAfterFail)).not.toContain('sk_live_999');
            const secretInput = flattenNodes(snapAfterFail.components).find(n => n.type === 'input' && n.label === 'API Key');
            expect(secretInput?.errors).toEqual(['[redacted]']);

            shouldPass = true;
            expect((await bridge.act(form.ref, 'submit')).ok).toBe(true);
            expect(submitted).toEqual([{ apiKey: 'sk_live_999' }]);
        } finally {
            bridge.dispose();
        }
    });

    it('supports hot-attach and excludes <Input type="hidden" />', async () => {
        render(
            <div>
                <Input aria-label="CSRF Token" type="hidden" defaultValue="csrf_secret_123" />
                <Input aria-label="Pre-mounted Input" defaultValue="hello" />
            </div>
        );
        const bridge = createBridgeHelpers();
        try {
            const snap = await bridge.snapshot();
            expect(JSON.stringify(snap)).not.toContain('csrf_secret_123');
            const inputs = flattenNodes(snap.components).filter(n => n.type === 'input');
            expect(inputs).toHaveLength(1);
            expect(inputs[0].state?.value).toBe('hello');
            expect((await bridge.act(inputs[0].ref, 'setValue', { value: 'updated' })).ok).toBe(true);
        } finally {
            bridge.dispose();
        }
    });

    it('supports atomic Select.select/deselect with max/onExceed, allowCreate, ambiguous rejection, and uncontrolled parity', async () => {
        const changes: unknown[] = [];
        const exceeded: Array<Record<string, unknown>> = [];
        const selectedEvents: unknown[] = [];
        const deselectedEvents: unknown[] = [];
        const createdEvents: unknown[] = [];
        const singleChanges: unknown[] = [];
        let singleCleared = 0;

        function ControlledMaxSelect() {
            const [selected, setSelected] = useState<string[]>([]);
            return (
                <Select
                    aria-label="Primary Tag"
                    multiple
                    max={1}
                    value={selected}
                    onChange={val => {
                        changes.push(val);
                        setSelected(Array.isArray(val) ? val.map(String) : []);
                    }}
                    onExceed={opt => { exceeded.push(opt as Record<string, unknown>); }}
                    optionList={[
                        { value: 'a', label: 'Alpha' },
                        { value: 'b', label: 'Beta' },
                    ]}
                />
            );
        }

        const bridge = createBridgeHelpers();
        try {
            render(
                <div>
                    <ControlledMaxSelect />
                    <Select
                        aria-label="Ambiguous Select"
                        optionList={[
                            { value: 'a', label: 'Duplicate' },
                            { value: 'b', label: 'Duplicate' },
                        ]}
                    />
                    <Select
                        aria-label="Callback Select"
                        multiple
                        allowCreate
                        filter
                        defaultValue={['x']}
                        onSelect={val => { selectedEvents.push(val); }}
                        onDeselect={val => { deselectedEvents.push(val); }}
                        onCreate={opt => { createdEvents.push(opt); }}
                        optionList={[
                            { value: 'x', label: 'X-Option' },
                            { value: 'y', label: 'Y-Option' },
                        ]}
                    />
                    <Select
                        aria-label="Uncontrolled Single"
                        defaultValue="a"
                        showClear
                        onChange={val => { singleChanges.push(val); }}
                        onClear={() => { singleCleared += 1; }}
                        optionList={[
                            { value: 'a', label: 'Alpha' },
                            { value: 'b', label: 'Beta' },
                        ]}
                    />
                </div>
            );

            const all = flattenNodes((await bridge.snapshot()).components);
            const maxSelect = all.find(n => n.type === 'select' && n.label === 'Primary Tag');
            const ambiguous = all.find(n => n.type === 'select' && n.label === 'Ambiguous Select');
            const callbackSelect = all.find(n => n.type === 'select' && n.label === 'Callback Select');
            const singleSelect = all.find(n => n.type === 'select' && n.label === 'Uncontrolled Single');
            if (!maxSelect || !ambiguous || !callbackSelect || !singleSelect) {
                throw new Error('Expected Select components');
            }

            // Controlled multiple max + onExceed via atomic select steps.
            expect((await bridge.act(maxSelect.ref, 'select', { value: 'a' })).ok).toBe(true);
            await expect(bridge.act(maxSelect.ref, 'select', { value: 'b' })).rejects.toThrow(/Cannot select more than 1/);
            expect(changes).toEqual([['a']]);
            expect(exceeded).toHaveLength(1);
            expect(exceeded[0]).toMatchObject({ value: 'b', label: 'Beta' });

            // Ambiguous label rejected; exact value accepted.
            await expect(bridge.act(ambiguous.ref, 'select', { value: 'Duplicate' })).rejects.toThrow(/ambiguous/i);
            expect((await bridge.act(ambiguous.ref, 'select', { value: 'b' })).ok).toBe(true);

            // Multi-step atomic deselect + select + allowCreate.
            const { results } = await bridge.runSteps([
                { ref: callbackSelect.ref, action: 'deselect', args: { value: 'x' } },
                { ref: callbackSelect.ref, action: 'select', args: { value: 'y' } },
                { ref: callbackSelect.ref, action: 'select', args: { value: 'custom-tag' } },
            ]);
            expect(results.every(r => r.ok)).toBe(true);
            expect(deselectedEvents).toEqual(['x']);
            expect(selectedEvents).toEqual(['y', 'custom-tag']);
            expect(createdEvents).toHaveLength(1);

            // Uncontrolled single Select fires onChange and onClear.
            expect((await bridge.act(singleSelect.ref, 'select', { value: 'b' })).ok).toBe(true);
            expect((await bridge.act(singleSelect.ref, 'clear')).ok).toBe(true);
            expect(singleChanges).toEqual(['b', undefined]);
            expect(singleCleared).toBe(1);
        } finally {
            bridge.dispose();
        }
    });

    it('enforces atomic constraints across RadioGroup, Slider, TagInput, SideSheet, Rating, Transfer, Cascader, TreeSelect, and input controls', async () => {
        const sliderValues: number[] = [];
        const tagExceeds: unknown[] = [];
        const tagInputExceeds: string[] = [];
        const dateChanges: unknown[] = [];
        const timeChanges: unknown[] = [];
        const treeChanges: unknown[] = [];
        const cascaderChanges: unknown[] = [];

        function ControlledMultiSelectors() {
            const [treeVal, setTreeVal] = useState<string[]>(['one']);
            const [cascaderVal, setCascaderVal] = useState<string[][]>([['us', 'ny']]);
            return (
                <div>
                    <TreeSelect
                        aria-label="Multi Tree"
                        multiple
                        value={treeVal}
                        onChange={val => {
                            const next = Array.isArray(val) ? val.map(String) : [];
                            treeChanges.push(next);
                            setTreeVal(next);
                        }}
                        treeData={[
                            { key: 'k1', value: 'one', label: 'One' },
                            { key: 'k2', value: 'two', label: 'Two' },
                        ]}
                    />
                    <Cascader
                        aria-label="Multi Cascader"
                        multiple
                        value={cascaderVal}
                        onChange={val => {
                            const next = Array.isArray(val) ? (val as string[][]) : [];
                            cascaderChanges.push(next);
                            setCascaderVal(next);
                        }}
                        treeData={[
                            {
                                value: 'us',
                                label: 'US',
                                children: [
                                    { value: 'ny', label: 'New York' },
                                    { value: 'sf', label: 'San Francisco' },
                                ],
                            },
                        ]}
                    />
                </div>
            );
        }

        const bridge = createBridgeHelpers();
        try {
            render(
                <SideSheet visible title="Locked Drawer" closable={false} maskClosable={false} motion={false}>
                    <div>Drawer body</div>
                </SideSheet>
            );
            const sideSheet = flattenNodes((await bridge.snapshot()).components).find(
                n => n.type === 'drawer' && n.label === 'Locked Drawer'
            );
            expect(sideSheet?.actions).not.toContain('close');
            if (!sideSheet) {
                throw new Error('Expected SideSheet');
            }
            await expect(bridge.act(sideSheet.ref, 'close')).rejects.toThrow();
            cleanup();

            render(
                <div>
                    <RadioGroup aria-label="Plan" defaultValue="free">
                        <Radio value="free">Free</Radio>
                        <Radio value="pro" disabled>Pro</Radio>
                    </RadioGroup>
                    <Slider aria-label="Volume" min={0} max={100} step={10} defaultValue={20} onChange={v => { sliderValues.push(Number(v)); }} />
                    <TagInput
                        aria-label="Tags"
                        max={2}
                        maxLength={5}
                        allowDuplicates={false}
                        defaultValue={['one']}
                        onExceed={list => { tagExceeds.push(list); }}
                        onInputExceed={val => { tagInputExceeds.push(val); }}
                    />
                    <Rating aria-label="Score" defaultValue={3} allowClear={false} />
                    <Tree aria-label="Org Tree" treeData={[{ key: 'n1', value: 'eng', label: 'Engineering' }, { key: 'n2', value: 'sec', label: 'Security', disabled: true }]} />
                    <Transfer aria-label="Members" dataSource={[{ key: 'tk1', value: 'tv1', label: 'Item 1' }, { key: 'tk2', value: 'tv2', label: 'Item 2' }]} />
                    <TextArea aria-label="Secret Key" data-agent-secret="true" defaultValue="sk_textarea_secret" />
                    <InputNumber aria-label="Secret PIN" data-agent-secret="true" defaultValue={987654} />
                    <Input aria-label="Short Code" maxLength={4} defaultValue="ab" />
                    <TextArea aria-label="Short Note" maxLength={5} defaultValue="hi" />
                    <Select
                        aria-label="Locked Multi Select"
                        multiple
                        defaultValue={['locked']}
                        optionList={[{ value: 'locked', label: 'Locked', disabled: true }, { value: 'open', label: 'Open' }]}
                    />
                    <Cascader
                        aria-label="Region Cascader"
                        treeData={[
                            { value: 'us', label: 'US', children: [{ value: 'us-dt', label: 'Downtown' }] },
                            { value: 'ca', label: 'CA', disabled: true, children: [{ value: 'ca-dt', label: 'Downtown' }] },
                        ]}
                    />
                    <DatePicker
                        aria-label="Booking Date"
                        disabledDate={d => Boolean(d && d.getFullYear() === 2025 && d.getMonth() === 0 && d.getDate() === 1)}
                        onChange={(_d, s) => { dateChanges.push(s); }}
                    />
                    <TimePicker aria-label="Meeting Time" disabledHours={() => [3]} onChange={(_t, s) => { timeChanges.push(s); }} />
                    <Tabs defaultActiveKey="t1"><Tabs.TabPane tab="One" itemKey="t1">Body 1</Tabs.TabPane></Tabs>
                    <ControlledMultiSelectors />
                </div>
            );

            const snap = await bridge.snapshot();
            expect(JSON.stringify(snap)).not.toContain('sk_textarea_secret');
            expect(JSON.stringify(snap)).not.toContain('987654');
            const all = flattenNodes(snap.components);

            const radio = all.find(n => n.type === 'radio-group' && n.label === 'Plan');
            const slider = all.find(n => n.type === 'slider' && n.label === 'Volume');
            const tagInput = all.find(n => n.type === 'tag-input' && n.label === 'Tags');
            const rating = all.find(n => n.type === 'rating' && n.label === 'Score');
            const tree = all.find(n => n.type === 'tree' && n.label === 'Org Tree');
            const transfer = all.find(n => n.type === 'transfer');
            const shortCode = all.find(n => n.type === 'input' && n.label === 'Short Code');
            const shortNote = all.find(n => n.type === 'textarea' && n.label === 'Short Note');
            const lockedSelect = all.find(n => n.type === 'select' && n.label === 'Locked Multi Select');
            const cascader = all.find(n => n.type === 'cascader' && n.label === 'Region Cascader');
            const datePicker = all.find(n => n.type === 'date-picker' && n.label === 'Booking Date');
            const timePicker = all.find(n => n.type === 'time-picker' && n.label === 'Meeting Time');
            const tabs = all.find(n => n.type === 'tabs');
            const multiTree = all.find(n => n.type === 'tree-select' && n.label === 'Multi Tree');
            const multiCascader = all.find(n => n.type === 'cascader' && n.label === 'Multi Cascader');

            if (!radio || !slider || !tagInput || !rating || !tree || !transfer || !shortCode || !shortNote || !lockedSelect || !cascader || !datePicker || !timePicker || !tabs || !multiTree || !multiCascader) {
                throw new Error('Expected all test components to be registered');
            }

            await expect(bridge.act(radio.ref, 'select', { value: 'pro' })).rejects.toThrow(/disabled/i);
            await expect(bridge.act(radio.ref, 'select', { value: 'missing' })).rejects.toThrow(/not found/i);

            expect((await bridge.act(slider.ref, 'setValue', { value: 37 })).ok).toBe(true);
            expect(sliderValues[sliderValues.length - 1]).toBe(40);

            expect(tagInput.actions.some(a => a.startsWith('setValue'))).toBe(false);
            await expect(bridge.act(tagInput.ref, 'addTag', { value: 'one' })).rejects.toThrow(/duplicate/i);
            await expect(bridge.act(tagInput.ref, 'addTag', { value: 'toolong' })).rejects.toThrow(/maxLength/i);
            expect(tagInputExceeds).toEqual(['toolong']);
            expect((await bridge.act(tagInput.ref, 'addTag', { value: 'two' })).ok).toBe(true);
            await expect(bridge.act(tagInput.ref, 'addTag', { value: 'three' })).rejects.toThrow(/more than 2/i);
            expect(tagExceeds).toHaveLength(1);
            expect((await bridge.act(tagInput.ref, 'removeTag', { value: 'one' })).ok).toBe(true);

            await expect(bridge.act(rating.ref, 'setValue', { value: 0 })).rejects.toThrow(/allowClear/i);
            await expect(bridge.act(tree.ref, 'select', { value: 'sec' })).rejects.toThrow(/disabled/i);
            await expect(bridge.act(shortCode.ref, 'setValue', { value: '12345' })).rejects.toThrow(/maxLength/i);
            await expect(bridge.act(shortNote.ref, 'setValue', { value: '123456' })).rejects.toThrow(/maxLength/i);

            await expect(bridge.act(lockedSelect.ref, 'deselect', { value: 'locked' })).rejects.toThrow(/disabled/i);
            expect((await bridge.act(lockedSelect.ref, 'select', { value: 'open' })).ok).toBe(true);

            // Transfer atomic multi-step select + deselect + not-found guard.
            expect(transfer.actions.some(a => a.startsWith('setValue'))).toBe(false);
            await expect(bridge.act(transfer.ref, 'select', { value: 'missing' })).rejects.toThrow(/not found/i);
            const { snapshots: trSnaps } = await bridge.runSteps([
                { ref: transfer.ref, action: 'select', args: { value: 'tv1' } },
                { ref: transfer.ref, action: 'select', args: { value: 'tv2' } },
                { ref: transfer.ref, action: 'deselect', args: { value: 'tv1' } },
            ]);
            expect(trSnaps[2].find(n => n.ref === transfer.ref)?.state?.selectedValues).toEqual(['tv2']);

            // Cascader single select guards.
            await expect(bridge.act(cascader.ref, 'select', { value: 'Downtown' })).rejects.toThrow(/ambiguous/i);
            await expect(bridge.act(cascader.ref, 'select', { value: 'ca-dt' })).rejects.toThrow(/disabled/i);
            await expect(bridge.act(cascader.ref, 'select', { value: 'us' })).rejects.toThrow(/not a leaf/i);

            // DatePicker & TimePicker validation.
            await expect(bridge.act(datePicker.ref, 'setValue', { value: 'not-a-date' })).rejects.toThrow(/Invalid date/i);
            await expect(bridge.act(datePicker.ref, 'setValue', { value: '2025-01-01' })).rejects.toThrow(/disabled/i);
            expect((await bridge.act(datePicker.ref, 'setValue', { value: '2026-05-15T00:00:00.000Z' })).ok).toBe(true);
            expect(dateChanges).toHaveLength(1);

            await expect(bridge.act(timePicker.ref, 'setValue', { value: 'not-a-time' })).rejects.toThrow(/Invalid time/i);
            await expect(bridge.act(timePicker.ref, 'setValue', { value: '03:15:00' })).rejects.toThrow(/disabled/i);
            expect(timeChanges).toEqual([]);
            expect((await bridge.act(timePicker.ref, 'setValue', { value: '10:30:00' })).ok).toBe(true);
            expect(timeChanges).toEqual(['10:30:00']);

            await expect(bridge.act(tabs.ref, 'select', { key: 'missing' })).rejects.toThrow(/not found/i);
            await expect(bridge.act(tree.ref, 'select', { value: 'missing' })).rejects.toThrow(/not found/i);

            // Controlled multiple TreeSelect & Cascader atomic toggle steps without duplicate onChange.
            await bridge.runSteps([
                { ref: multiTree.ref, action: 'toggle', args: { value: 'one' } },
                { ref: multiTree.ref, action: 'toggle', args: { value: 'two' } },
                { ref: multiCascader.ref, action: 'toggle', args: { value: ['us', 'ny'] } },
                { ref: multiCascader.ref, action: 'toggle', args: { value: ['us', 'sf'] } },
            ]);
            expect(treeChanges).toEqual([[], ['two']]);
            expect(cascaderChanges).toEqual([[], [['us', 'sf']]]);
        } finally {
            bridge.dispose();
        }
    });
});
