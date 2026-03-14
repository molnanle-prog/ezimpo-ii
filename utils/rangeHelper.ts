export const parsePageRange = (input: string): Set<number> => {
    const pages = new Set<number>();
    if (!input) return pages;
    const parts = input.split(',');
    for (const part of parts) {
        const trimmed = part.trim();
        if (!trimmed) continue;
        if (trimmed.includes('-')) {
            const [startStr, endStr] = trimmed.split('-').map(s => s.trim());
            const start = parseInt(startStr, 10);
            const end = parseInt(endStr, 10);
            if (!isNaN(start) && !isNaN(end)) {
                for (let i = Math.min(start, end); i <= Math.max(start, end); i++) pages.add(i);
            }
        } else {
            const num = parseInt(trimmed, 10);
            if (!isNaN(num)) pages.add(num);
        }
    }
    return pages;
};
