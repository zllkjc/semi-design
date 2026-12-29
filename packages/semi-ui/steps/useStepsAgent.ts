import React, { Children, isValidElement, useRef } from 'react';
import { useAgentComponent } from '@ui-connect/core';
import { act, extractAgentText } from '../_utils/agent';

export function useStepsAgent(props: {
    current?: number;
    initial?: number;
    status?: string;
    children?: React.ReactNode;
    onChange?: (current: number) => void;
    'aria-label'?: string
}) {
    const rootRef = useRef<HTMLDivElement>(null);
    const current = props.current ?? 0;
    const initial = props.initial ?? 0;
    const status = props.status ?? 'process';
    const resolveSteps = () =>
        (Children.toArray(props.children).filter(c => isValidElement(c)) as Array<React.ReactElement<any>>).map((child, idx) => {
            const index = initial + idx;
            return {
                index,
                title: extractAgentText(child.props.title),
                description: extractAgentText(child.props.description),
                status: child.props.status || (index === current ? status : index < current ? 'finish' : 'wait'),
                active: index === current,
            };
        });

    useAgentComponent(() => ({
        type: 'steps',
        getElement: () => rootRef.current,
        getMeta: () => ({ label: props['aria-label'] || undefined }),
        getState: () => ({ current, status, count: resolveSteps().length }),
        getItems: resolveSteps,
        actions: typeof props.onChange === 'function'
            ? {
                setCurrent: act('Switch active step by index or title', p => {
                    const items = resolveSteps();
                    const target = items.find(i => i.index === p?.index || (p?.title != null && i.title === String(p.title))) ?? (typeof p?.step === 'number' ? items[p.step] : undefined);
                    if (!target) throw new Error(`Step not found: ${JSON.stringify(p)}`);
                    if (target.index !== current) props.onChange?.(target.index);
                }),
            }
            : undefined,
    }));

    return rootRef;
}
