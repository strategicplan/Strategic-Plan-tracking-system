export function formatFirestoreErrorMessage(
  err: unknown,
  fallback = 'ไม่สามารถบันทึกข้อมูลได้ กรุณาลองใหม่อีกครั้ง'
): string {
  const rawMsg = err instanceof Error ? err.message : fallback;
  try {
    const parsed = JSON.parse(rawMsg) as {
      error?: string;
      operationType?: string;
      path?: string;
      debugContext?: Record<string, string | number | boolean>;
      authInfo?: { userId?: string | null };
    };
    if (parsed && typeof parsed === 'object' && parsed.error) {
      const lower = parsed.error.toLowerCase();
      const debugParts = parsed.debugContext
        ? Object.entries(parsed.debugContext).map(([k, v]) => `${k}=${v}`)
        : [];
      if (parsed.authInfo?.userId) {
        debugParts.push(`fbAuth=yes`);
      }
      const debugSuffix = debugParts.length > 0 ? ` (${debugParts.join(', ')})` : '';
      const opDetail = parsed.operationType
        ? ` [${parsed.operationType}${parsed.path ? `: ${parsed.path}` : ''}${debugSuffix}]`
        : '';
      if (lower.includes('permission') || lower.includes('insufficient')) {
        return `บันทึกข้อมูลไม่สำเร็จ: ไม่มีสิทธิ์เข้าถึงหรือแก้ไขรายการนี้ (Missing or insufficient permissions)${opDetail} — กรุณารีเฟรชหน้าเว็บแล้วลองใหม่อีกครั้ง`;
      }
      if (lower.includes('quota')) {
        return 'บันทึกข้อมูลไม่สำเร็จ: เกินโควตาการใช้งานฟรีรายวันของฐานข้อมูล (Quota exceeded) กรุณาลองใหม่ในวันถัดไปหรืออัปเกรดแผน';
      }
      if (lower.includes('offline') || lower.includes('network')) {
        return 'บันทึกข้อมูลไม่สำเร็จ: ไม่สามารถเชื่อมต่อฐานข้อมูลได้ กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ต';
      }
      return `บันทึกข้อมูลไม่สำเร็จ: ${parsed.error}${opDetail}`;
    }
  } catch {
    // Non-JSON error message
  }
  return rawMsg || fallback;
}
