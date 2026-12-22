import type { LabCatalog } from '@/lib/lab'

export const catalog: LabCatalog = {
  open: true,
  settings: {
    print_fee_cents: 800, frame_fee_cents: 1500, mat_mm: 50, mat_m2_cents: 4000,
    shipping_print_cents: 1200, shipping_framed_cents: 3900, min_dpi: 100,
  },
  formats: [
    { id: '30x30', width_mm: 300, height_mm: 300 },
    { id: '30x40', width_mm: 300, height_mm: 400 },
    { id: '40x60', width_mm: 400, height_mm: 600 },
    { id: '50x70', width_mm: 500, height_mm: 700 },
    { id: '100x150', width_mm: 1000, height_mm: 1500 },
  ],
  papers: [
    { id: 'satin', name: 'Papier satin', description: '', finish: 'satin', price_m2_cents: 6000 },
    { id: 'photo-rag', name: 'Papier coton', description: '', finish: 'mat', price_m2_cents: 12000 },
  ],
  frames: [{ id: 'accent-noir', name: 'Alu noir', material: 'metal', color: '#1b1b1d', width_mm: 7.8, price_m_cents: 1800 }],
}
