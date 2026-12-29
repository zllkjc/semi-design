import React from 'react';
import { useAgentComponent } from '@ui-connect/core';
import { act, createSyntheticAgentEvent, extractAgentText } from '../_utils/agent';
import type { EventObject } from '@douyinfe/semi-foundation/calendar/foundation';

interface CalendarAgentBridgeProps {
    getElement: () => HTMLElement | null;
    mode?: string;
    displayValue?: Date;
    events?: EventObject[];
    header?: React.ReactNode;
    onClick?: (e: React.MouseEvent, value: Date) => void
}

export function CalendarAgentBridge({ getElement, mode, displayValue, events, header, onClick }: CalendarAgentBridgeProps): React.ReactElement | null {
    useAgentComponent(() => ({
        type: 'calendar',
        getElement,
        getMeta: () => ({ label: extractAgentText(header) || undefined }),
        getState: () => ({ mode: mode || 'week', displayValue: displayValue instanceof Date ? displayValue.toISOString() : undefined, eventCount: Array.isArray(events) ? events.length : 0 }),
        getItems: () => (events || []).map(ev => ({ key: ev.key, allDay: Boolean(ev.allDay), start: ev.start instanceof Date ? ev.start.toISOString() : undefined, end: ev.end instanceof Date ? ev.end.toISOString() : undefined, text: extractAgentText(ev.children) })),
        actions: typeof onClick === 'function'
            ? {
                clickDate: act('Trigger calendar date click handler with an ISO date string', p => {
                    const targetDate = p?.date ? new Date(String(p.date)) : (displayValue || new Date());
                    if (Number.isNaN(targetDate.getTime())) throw new Error(`Invalid calendar date: ${String(p?.date)}`);
                    onClick(createSyntheticAgentEvent(getElement()) as any, targetDate);
                }),
            }
            : undefined,
    }));
    return null;
}
