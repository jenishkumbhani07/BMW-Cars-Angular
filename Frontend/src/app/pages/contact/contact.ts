import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api.service';
import { INQUIRY_TYPES, SystemSettings } from '../../models/bmw.models';

@Component({
  selector: 'app-contact',
  imports: [FormsModule],
  templateUrl: './contact.html',
  styleUrl: './contact.css',
})
export class ContactPage implements OnInit {
  private readonly api = inject(ApiService);

  protected readonly settings = signal<SystemSettings | null>(null);
  protected readonly inquiryTypes = INQUIRY_TYPES;

  protected fullName = '';
  protected email = '';
  protected phone = '';
  protected inquiryType = INQUIRY_TYPES[0];
  protected preferredContact = 'Phone';
  protected message = '';

  protected readonly submitting = signal(false);
  protected readonly feedback = signal<{ type: 'success' | 'error'; text: string } | null>(null);

  ngOnInit(): void {
    this.api.getSettings().subscribe({ next: (s) => this.settings.set(s) });
  }

  protected submit(): void {
    if (!this.fullName.trim() || !this.email.trim() || !this.message.trim()) {
      this.feedback.set({ type: 'error', text: 'Full name, email, and message are required.' });
      return;
    }
    this.submitting.set(true);
    this.feedback.set(null);
    this.api
      .createEnquiry({
        fullName: this.fullName.trim(),
        email: this.email.trim(),
        phone: this.phone.trim(),
        inquiryType: this.inquiryType,
        preferredContact: this.preferredContact,
        message: this.message.trim(),
      })
      .subscribe({
        next: (saved) => {
          this.submitting.set(false);
          this.feedback.set({
            type: 'success',
            text: `Enquiry received! Ticket Reference: ${saved.ticketId}.`,
          });
          this.fullName = '';
          this.email = '';
          this.phone = '';
          this.message = '';
        },
        error: (err) => {
          this.submitting.set(false);
          this.feedback.set({
            type: 'error',
            text: err?.error?.message || 'Unable to submit enquiry.',
          });
        },
      });
  }
}
