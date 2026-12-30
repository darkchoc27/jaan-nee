// ใส่ธีมที่เลือกไว้ก่อนวาดหน้า เพื่อไม่ให้จอกะพริบ (ไม่เลือก = ตามเครื่อง)
try {
  const t = localStorage.getItem('jaan-nee.theme');
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
} catch { /* ใช้ตามเครื่อง */ }
