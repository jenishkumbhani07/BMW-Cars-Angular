import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { Car, ReviewItem } from '../../models/bmw.models';

@Component({
  selector: 'app-reviews',
  imports: [FormsModule, DatePipe],
  templateUrl: './reviews.html',
  styleUrl: './reviews.css',
})
export class ReviewsPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);

  protected readonly reviews = signal<ReviewItem[]>([]);
  protected readonly cars = signal<Car[]>([]);
  protected readonly loading = signal(true);

  protected userName = '';
  protected userEmail = '';
  protected carModel = '';
  protected rating = 5;
  protected reviewText = '';
  protected readonly submitting = signal(false);
  protected readonly feedback = signal<{ type: 'success' | 'error'; text: string } | null>(null);

  protected readonly approvedReviews = computed(() =>
    this.reviews().filter((r) => r.status === 'Approved')
  );

  protected readonly avgRating = computed(() => {
    const list = this.approvedReviews();
    if (!list.length) return '5.0';
    return (list.reduce((sum, r) => sum + Number(r.rating || 5), 0) / list.length).toFixed(1);
  });

  ngOnInit(): void {
    const user = this.auth.currentUser();
    if (user) {
      this.userName = user.name;
      this.userEmail = user.email;
    }
    this.loadReviews();
    this.api.getCars().subscribe({
      next: (cars) => {
        this.cars.set(cars);
        if (cars.length) this.carModel = cars[0].modelName;
      },
    });
  }

  protected loadReviews(): void {
    this.loading.set(true);
    this.api.getReviews('Approved').subscribe({
      next: (rows) => {
        this.reviews.set(rows);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  protected stars(n: number): string {
    const full = Math.max(0, Math.min(5, Math.round(n)));
    return '★'.repeat(full) + '☆'.repeat(5 - full);
  }

  protected submit(): void {
    if (!this.userName.trim() || !this.carModel.trim() || !this.reviewText.trim()) {
      this.feedback.set({ type: 'error', text: 'Please fill name, model, and review text.' });
      return;
    }
    this.submitting.set(true);
    this.feedback.set(null);
    this.api
      .createReview({
        userName: this.userName.trim(),
        userEmail: this.userEmail.trim(),
        carModel: this.carModel.trim(),
        rating: Number(this.rating),
        reviewText: this.reviewText.trim(),
      })
      .subscribe({
        next: (saved) => {
          this.reviews.update((list) => [saved, ...list]);
          this.reviewText = '';
          this.rating = 5;
          this.submitting.set(false);
          this.feedback.set({ type: 'success', text: 'Thank you! Your review has been published.' });
        },
        error: (err) => {
          this.submitting.set(false);
          this.feedback.set({ type: 'error', text: err?.error?.message || 'Unable to submit review.' });
        },
      });
  }
}
