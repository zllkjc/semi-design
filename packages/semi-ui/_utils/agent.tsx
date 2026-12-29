import React from 'react';
import type { useAgentComponent } from '@ui-connect/core';
export { toSerializable as toAgentSerializable } from '@douyinfe/semi-foundation/utils/command';

type AgentAction = NonNullable<ReturnType<Parameters<typeof useAgentComponent>[0]>['actions']>[string];

/**
 * Returns true when a direct `data-agent-secret` prop value opts into secret redaction.
 * Explicit falsy values (`false`, `'false'`, `null`, `undefined`) do not mark the field secret.
 */
export function isAgentSecretProp(value: unknown): boolean {
    return (
        value !== undefined &&
        value !== null &&
        value !== false &&
        String(value).trim().toLowerCase() !== 'false'
    );
}

/**
 * Splits `data-agent-secret` and `data-agent-ignore` out of rest props so wrappers
 * and inner controls preserve secret stripping and ignore semantics consistently.
 */
export function splitAgentDataProps(rest: Record<string, unknown>) {
    const { 'data-agent-secret': agentSecret, 'data-agent-ignore': agentIgnore, ...cleanRest } = rest;
    const isDirectSecret = isAgentSecretProp(agentSecret);
    return {
        cleanRest,
        secretAttr: isDirectSecret ? { 'data-agent-secret': agentSecret } : {},
        wrapperAgentAttrs: {
            ...(agentIgnore !== undefined ? { 'data-agent-ignore': agentIgnore } : {}),
            ...(isDirectSecret ? { 'data-agent-secret': agentSecret } : {}),
        },
    };
}

/**
 * Picks standard ARIA accessibility attributes to mirror onto outer wrappers.
 */
export function pickAgentAriaProps(props: Record<string, any>) {
    return {
        'aria-label': props['aria-label'],
        'aria-labelledby': props['aria-labelledby'],
        'aria-errormessage': props['aria-errormessage'],
        'aria-describedby': props['aria-describedby'],
        'aria-invalid': props['aria-invalid'],
    };
}

/**
 * Builds a minimal safe synthetic event fallback for Semi Foundation handlers
 * that expect an event object with stopPropagation/preventDefault/target.
 */
export function createSyntheticAgentEvent(target?: Element | null): any {
    const resolvedTarget = target ?? undefined;
    return {
        target: resolvedTarget,
        currentTarget: resolvedTarget,
        preventDefault: () => {},
        stopPropagation: () => {},
        persist: () => {},
        nativeEvent: {
            target: resolvedTarget,
            preventDefault: () => {},
            stopPropagation: () => {},
            stopImmediatePropagation: () => {},
        },
    };
}

/**
 * Extracts readable plain text from a ReactNode (for Semi title/label/children props).
 */
export function extractAgentText(node: React.ReactNode): string | undefined {
    const parts: string[] = [];
    const walk = (item: React.ReactNode): void => {
        if (item === null || item === undefined || typeof item === 'boolean') {
            return;
        }
        if (typeof item === 'string' || typeof item === 'number') {
            const text = String(item).trim();
            if (text) {
                parts.push(text);
            }
            return;
        }
        if (Array.isArray(item)) {
            for (const child of item) {
                walk(child);
            }
            return;
        }
        if (React.isValidElement(item)) {
            const props = item.props as { children?: React.ReactNode; text?: unknown } | null;
            if (props && typeof props.text === 'string' && props.text.trim()) {
                parts.push(props.text.trim());
                return;
            }
            if (props && 'children' in props) {
                walk(props.children);
            }
            return;
        }
        if (typeof item === 'object' && 'text' in (item as unknown as Record<string, unknown>)) {
            walk((item as { text?: React.ReactNode }).text);
        }
    };
    walk(node);
    const joined = parts.join(' ').replace(/\s+/g, ' ').trim();
    return joined || undefined;
}

/**
 * Builds standard AgentMeta from Semi component props while respecting `aria-labelledby`.
 */
export function buildAgentMeta(
    props: Record<string, any>,
    opts?: {
        label?: string;
        insetLabel?: React.ReactNode;
        placeholder?: unknown;
        disabled?: boolean;
        pending?: boolean;
        secret?: boolean;
        modal?: boolean
    }
) {
    const ownLabel = opts?.label ?? props['aria-label'] ?? extractAgentText(opts?.insetLabel);
    const rawPlaceholder = opts?.placeholder;
    const fallbackPlaceholder = !props['aria-labelledby'] && rawPlaceholder !== undefined
        ? (Array.isArray(rawPlaceholder)
            ? rawPlaceholder.filter(Boolean).join(' ~ ') || undefined
            : (typeof rawPlaceholder === 'string' ? rawPlaceholder || undefined : extractAgentText(rawPlaceholder as React.ReactNode)))
        : undefined;
    const label = ownLabel || fallbackPlaceholder;
    return {
        ...(label ? { label } : {}),
        ...(opts?.disabled !== undefined ? { disabled: Boolean(opts.disabled) } : {}),
        ...(opts?.pending !== undefined ? { pending: Boolean(opts.pending) } : {}),
        ...(opts?.secret ? { secret: true } : {}),
        ...(opts?.modal !== undefined ? { modal: Boolean(opts.modal) } : {}),
    };
}

/**
 * Concise action descriptor builder for thin component bridge adapters.
 */
export function act(
    description: string,
    execute: (input?: any) => any,
    inputSchema?: Record<string, any>
): AgentAction {
    return (inputSchema ? { description, inputSchema, execute } : { description, execute }) as AgentAction;
}

/**
 * Collects selectable option items from Semi group `options` prop or JSX children
 * (shared by CheckboxGroup and RadioGroup).
 */
export function collectOptionItems(
    options: Array<string | { value?: unknown; label?: React.ReactNode; disabled?: boolean }> | undefined,
    children: React.ReactNode
): Array<{ value: unknown; label: string; disabled?: boolean }> {
    if (Array.isArray(options)) {
        return options.map(opt =>
            typeof opt === 'string'
                ? { value: opt, label: opt }
                : { value: opt.value, label: extractAgentText(opt.label) ?? String(opt.value ?? ''), ...(opt.disabled ? { disabled: true } : {}) }
        );
    }
    const items: Array<{ value: unknown; label: string; disabled?: boolean }> = [];
    React.Children.forEach(children, child => {
        if (React.isValidElement(child) && 'value' in (child.props as Record<string, unknown>)) {
            const p = child.props as { value?: unknown; children?: React.ReactNode; disabled?: boolean };
            items.push({ value: p.value, label: extractAgentText(p.children) ?? String(p.value ?? ''), ...(p.disabled ? { disabled: true } : {}) });
        }
    });
    return items;
}
