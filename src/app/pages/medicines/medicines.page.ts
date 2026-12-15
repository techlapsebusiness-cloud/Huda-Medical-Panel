import { Component } from '@angular/core';
import { PharmacyApiService } from '../../core/services/pharmacy-api.service';

@Component({
  selector: 'app-medicines',
  templateUrl: './medicines.page.html',
  styleUrls: ['./medicines.page.scss'],
  standalone: false,
})
export class MedicinesPage {
  q = '';
  rows: any[] = [];
  error = '';
  searched = false;

  constructor(private api: PharmacyApiService) {}

  async search() {
    this.error = '';
    this.searched = true;
    try {
      this.rows = await this.api.searchMasterMedicines(this.q.trim());
    } catch (e: any) {
      this.rows = [];
      this.error = e?.error?.error?.message || 'Search failed';
    }
  }
}
