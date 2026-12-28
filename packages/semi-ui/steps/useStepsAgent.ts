import React, { Children, isValidElement, useRef } from 'react';
import { useAgentComponent } from '@ui-connect/core';
import { extractAgentText } from '../_utils/agent';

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
        (Children.toArray(props.children).filter(isValidElement) as Array<React.ReactElement<any>>).map((child, idx) => {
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
                setCurrent: {
                    description: 'Switch active step by index or title',
                    execute: (params?: Record<string, any>) => {
                        const items = resolveSteps();
                        const target = items.find(i => i.index === params?.index || (params?.title != null && i.title === String(params.title)))
                            ?? (typeof params?.step === 'number' ? items[params.step] : undefined);
                        if (!target) {
                            throw new Error(`Step not found: ${JSON.stringify(params)}`);
                        }
                        if (target.index !== current) {
                            props.onChange?.(target.index);
                        }
                    },
                },
            }
            : undefined,
    }));

    return rootRef;
}
