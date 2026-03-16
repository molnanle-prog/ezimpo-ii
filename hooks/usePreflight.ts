import { useState, useCallback } from 'react';

export interface PreflightIssue {
    type: 'RESOLUTION' | 'COLORSPACE' | 'FONT';
    severity: 'warning' | 'danger';
    message: string;
    details: any;
}

export interface PreflightPageResult {
    page: number;
    issues: PreflightIssue[];
}

export interface PreflightResults {
    pages: PreflightPageResult[];
    summary: {
        lowResCount: number;
        rgbCount: number;
        missingFontCount: number;
        totalIssues: number;
        imageCount: number;
        fontCount: number;
        pageCount: number;
    };
}

export const usePreflight = () => {
    const [isScanning, setIsScanning] = useState(false);
    const [results, setResults] = useState<PreflightResults | null>(null);
    const [error, setError] = useState<string | null>(null);

    const scanPdf = useCallback(async (filePath: string) => {
        if (!filePath) return;

        setIsScanning(true);
        setError(null);

        try {
            const electronAPI = (window as any).electronAPI;
            if (!electronAPI || !electronAPI.performPreflightScan) {
                console.log("[usePreflight] Preflight scan skipped: Not in Electron environment.");
                setIsScanning(false);
                return;
            }

            const response = await electronAPI.performPreflightScan(filePath);

            if (response.success) {
                setResults(response.results);
            } else {
                setError(response.error || "검사 중 알 수 없는 오류가 발생했습니다.");
            }
        } catch (err: any) {
            setError(err.message || "시스템 오류가 발생했습니다.");
            console.error("[usePreflight] Scan failed:", err);
        } finally {
            setIsScanning(false);
        }
    }, []);

    const resetResults = useCallback(() => {
        setResults(null);
        setError(null);
    }, []);

    return {
        isScanning,
        results,
        error,
        scanPdf,
        resetResults
    };
};
