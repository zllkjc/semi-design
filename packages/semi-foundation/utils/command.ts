/**
 * Pure framework-agnostic option lookup and command validation helpers
 * shared by Semi Foundation UI handlers and semantic Agent commands.
 */

export function resolveOptionByTarget<T>(
    options: readonly T[],
    target: unknown,
    getValue: (option: T) => unknown,
    getLabel: (option: T) => string | undefined,
    kind = 'Option'
): T | undefined {
    const exactMatches = options.filter(option => getValue(option) === target);
    if (exactMatches.length === 1) {
        return exactMatches[0];
    }
    if (exactMatches.length > 1) {
        throw new Error(`Ambiguous ${kind.toLowerCase()} value "${String(target)}" (${exactMatches.length} matches).`);
    }

    const targetLabel = String(target);
    const labelMatches = options.filter(option => {
        const label = getLabel(option);
        return label !== undefined && label === targetLabel;
    });
    if (labelMatches.length === 1) {
        return labelMatches[0];
    }
    if (labelMatches.length > 1) {
        throw new Error(
            `Ambiguous ${kind.toLowerCase()} label "${targetLabel}" (${labelMatches.length} matches). Pass an exact value instead.`
        );
    }
    return undefined;
}

export function assertNotDisabled(disabled: unknown, message: string): void {
    if (disabled) {
        throw new Error(message);
    }
}

/**
 * Produces a lightweight JSON-safe summary for option values or identifiers.
 * Framework-agnostic: skips objects carrying a React element symbol (`$$typeof`).
 */
export function toSerializable(value: unknown, depth = 0): unknown {
    if (value === null || value === undefined || typeof value === 'boolean' || typeof value === 'number') {
        return value;
    }
    if (typeof value === 'string') {
        return value.length > 160 ? `${value.slice(0, 157)}...` : value;
    }
    if (value instanceof Date) {
        return Number.isNaN(value.getTime()) ? undefined : value.toISOString();
    }
    if (depth >= 2) {
        return undefined;
    }
    if (Array.isArray(value)) {
        return value
            .slice(0, 10)
            .map(item => toSerializable(item, depth + 1))
            .filter(item => item !== undefined);
    }
    if (typeof value === 'object' && !('$$typeof' in (value as Record<string, unknown>))) {
        const result: Record<string, unknown> = {};
        let count = 0;
        for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
            if (k.startsWith('_') || typeof v === 'function') {
                continue;
            }
            const serialized = toSerializable(v, depth + 1);
            if (serialized !== undefined) {
                result[k] = serialized;
                count += 1;
                if (count >= 12) {
                    break;
                }
            }
        }
        return result;
    }
    return undefined;
}
