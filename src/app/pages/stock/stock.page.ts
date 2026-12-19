import { Component, OnInit } from '@angular/core';
import { PharmacyApiService } from '../../core/services/pharmacy-api.service';

@Component({
  selector: 'app-stock',
  templateUrl: './stock.page.html',
  styleUrls: ['./stock.page.scss'],
  standalone: false,
})
export class StockPage implements OnInit {
  summary: any = null;
  medicines: any[] = [];
  medicineTotal = 0;
  medicineSkip = 0;
  readonly medicineLimit = 25;
  barcode = '';
  q = '';
  drugs: any[] = [];
  receive = { drugId: '', batchNo: '', qty: 10, mrpPaise: 0, costPaise: 0, expiryDate: '' };
  selectedName = '';
  mrpRupees = '';
  costRupees = '';
  message = '';
  error = '';
  showQuick = false;
  quickSaving = false;
  readonly forms = [
    'tablet', 'capsule', 'syrup', 'suspension', 'injection', 'drops', 'cream',
    'ointment', 'gel', 'inhaler', 'powder', 'sachet', 'device', 'other',
  ];
  readonly gstRates = [0, 5, 12, 18];
  quick = { brand_name: '', dosage_form: 'tablet', salt_name: '', strength: '', units_per_pack: 10, gst_rate_pct: 5 };
  quickErrors: Record<string, string> = {};
  quickSummary = '';

  constructor(private api: PharmacyApiService) {}

  async ngOnInit() {
    await this.load();
  }

  async load() {
    try {
      this.summary = await this.api.inventorySummary();
      const page = await this.api.listMedicines(this.medicineSkip, this.medicineLimit);
      this.medicines = page.data ?? [];
      this.medicineTotal = page.meta?.total ?? this.medicines.length;
    } catch (e: any) {
      this.error = e?.error?.error?.message || 'Failed to load stock';
    }
  }

  async nextMedicines() {
    if (this.medicineSkip + this.medicineLimit >= this.medicineTotal) return;
    this.medicineSkip += this.medicineLimit;
    await this.load();
  }

  async prevMedicines() {
    this.medicineSkip = Math.max(0, this.medicineSkip - this.medicineLimit);
    await this.load();
  }

  async search() {
    if (!this.q.trim()) {
      this.drugs = [];
      return;
    }
    this.drugs = await this.api.searchDrugs(this.q.trim());
  }

  pick(d: any) {
    this.receive.drugId = d.id || d._id;
    this.selectedName = `${d.brand_name || d.brandName || 'Drug'} ${d.strength || ''}`.trim();
    this.drugs = [];
    this.q = '';
  }

  clearPick() {
    this.receive.drugId = '';
    this.selectedName = '';
    this.mrpRupees = '';
    this.costRupees = '';
  }

  private strengthOk(value: string) {
    return /^\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu|%|% w\/v|% w\/w)$/i.test(value.trim());
  }

  private validateQuick() {
    const next: Record<string, string> = {};
    if (this.quick.brand_name.trim().length < 2) {
      next['brand_name'] = 'Enter the medicine name (at least 2 characters).';
    }
    if (!this.quick.salt_name.trim()) next['salt_name'] = 'Enter the salt name.';
    if (!this.quick.strength.trim()) {
      next['strength'] = 'Enter the strength, for example 650 mg.';
    } else if (!this.strengthOk(this.quick.strength)) {
      next['strength'] = 'Use a number and a unit, for example 650 mg.';
    }
    const units = Number(this.quick.units_per_pack);
    if (!Number.isInteger(units) || units < 1) {
      next['units_per_pack'] = 'Units per pack must be at least 1.';
    }
    return next;
  }

  private showQuickErrors(errors: Record<string, string>) {
    this.quickErrors = errors;
    const labels: Record<string, string> = {
      brand_name: 'Name',
      salt_name: 'Salt',
      strength: 'Strength',
      units_per_pack: 'Units per pack',
    };
    const names = [...new Set(Object.keys(errors).map((key) => labels[key] || key))];
    this.quickSummary = names.length ? `These fields need attention: ${names.join(', ')}.` : '';
  }

  async saveQuick() {
    this.error = '';
    this.message = '';
    const local = this.validateQuick();
    if (Object.keys(local).length) {
      this.showQuickErrors(local);
      return;
    }
    this.quickErrors = {};
    this.quickSummary = '';
    this.quickSaving = true;
    try {
      const created = await this.api.quickAddMedicine({
        brand_name: this.quick.brand_name,
        dosage_form: this.quick.dosage_form,
        composition: [{ salt_name: this.quick.salt_name, strength: this.quick.strength }],
        units_per_pack: Number(this.quick.units_per_pack),
        gst_rate_pct: Number(this.quick.gst_rate_pct),
      });
      this.pick(created);
      this.showQuick = false;
      this.quick = { brand_name: '', dosage_form: 'tablet', salt_name: '', strength: '', units_per_pack: 10, gst_rate_pct: 5 };
      this.message = 'Medicine added. Quantity below is still in base units.';
    } catch (e: any) {
      const details = e?.error?.error?.details;
      if (Array.isArray(details) && details.length) {
        const mapped: Record<string, string> = {};
        for (const item of details) {
          const path = String(item?.path || '');
          const message = item?.message || 'Check this field';
          if (path.includes('salt_name')) mapped['salt_name'] = message;
          else if (path.includes('strength')) mapped['strength'] = message;
          else if (path.includes('brand_name')) mapped['brand_name'] = message;
          else if (path.includes('units_per_pack')) mapped['units_per_pack'] = message;
        }
        if (Object.keys(mapped).length) {
          this.showQuickErrors(mapped);
          return;
        }
      }
      this.error = e?.error?.error?.message || 'Could not add the medicine';
    } finally {
      this.quickSaving = false;
    }
  }

  async submitReceive() {
    this.error = '';
    this.message = '';
    if (this.saveBlockReason) {
      this.error = this.saveBlockReason;
      return;
    }
    try {
      await this.api.receiveLot({
        drugId: this.receive.drugId,
        batchNo: this.receive.batchNo,
        qty: Number(this.receive.qty),
        mrpPaise: this.toPaise(this.mrpRupees),
        costPaise: this.toPaise(this.costRupees),
        expiryDate: this.receive.expiryDate || null,
        ...(this.barcode.trim() ? { barcode: this.barcode.trim() } : {}),
      });
      this.message = `Received ${this.receive.qty} × ${this.selectedName || 'stock'}`;
      this.resetForm();
      await this.load();
    } catch (e: any) {
      this.error = e?.error?.error?.message || 'Receive failed';
    }
  }

  get trackedCount(): number | string {
    const count = this.summary?.trackedDrugCount;
    if (typeof count === 'number') return count;
    return '—';
  }

  get lowStockCount(): number {
    return Number(this.summary?.lowStockCount ?? this.summary?.lowStock ?? 0);
  }

  get expiringCount(): number {
    return Number(this.summary?.expiringCount ?? this.summary?.expiring ?? 0);
  }

  private toPaise(rupees: string): number {
    return Math.round(parseFloat(rupees || '0') * 100) || 0;
  }

  get todayYmd(): string {
    const today = new Date();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    return `${today.getFullYear()}-${month}-${day}`;
  }

  get saveBlockReason(): string {
    if (!this.receive.drugId) return 'Choose a medicine before saving.';
    if (!String(this.receive.batchNo || '').trim()) return 'Enter a batch number.';
    const qty = Number(this.receive.qty);
    if (!Number.isFinite(qty)) return 'Enter a quantity.';
    if (qty <= 0) return 'Quantity must be greater than zero.';
    if (this.receive.expiryDate && this.receive.expiryDate < this.todayYmd) {
      return 'Expiry date is already past.';
    }
    const cost = Number(this.costRupees);
    const selling = Number(this.mrpRupees);
    if (!String(this.costRupees || '').trim() || !(cost > 0)) {
      return 'Enter a purchase price greater than zero.';
    }
    if (!String(this.mrpRupees || '').trim() || !(selling > 0)) {
      return 'Enter a selling price greater than zero.';
    }
    return '';
  }

  get canReceive(): boolean {
    return this.saveBlockReason === '';
  }

  get priceWarning(): string {
    const selling = Number(this.mrpRupees);
    const purchase = Number(this.costRupees);
    if (!String(this.mrpRupees || '').trim() || !String(this.costRupees || '').trim()) return '';
    if (!Number.isFinite(selling) || !Number.isFinite(purchase) || !(purchase > 0)) return '';
    if (selling < purchase) return 'Selling price is below the purchase price.';
    if (selling > purchase * 5) return 'Selling price is more than five times the purchase price.';
    return '';
  }

  private resetForm() {
    this.receive = { drugId: '', batchNo: '', qty: 10, mrpPaise: 0, costPaise: 0, expiryDate: '' };
    this.selectedName = '';
    this.mrpRupees = '';
    this.costRupees = '';
    this.barcode = '';
  }
}
