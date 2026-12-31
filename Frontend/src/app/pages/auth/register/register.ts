import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../services/auth.service';
import { onCarImgError } from '../../../models/bmw.models';

@Component({
  selector: 'app-register',
  imports: [FormsModule, RouterLink],
  templateUrl: './register.html',
  styleUrl: './register.css',
})
export class Register {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly onCarImgError = onCarImgError;

  protected name = '';
  protected email = '';
  protected phone = '';
  protected password = '';
  protected readonly loading = signal(false);
  protected readonly error = signal('');

  protected submit(): void {
    if (!this.name.trim() || !this.email.trim() || this.password.length < 6) {
      this.error.set('Please fill all required fields (password minimum 6 characters).');
      return;
    }

    this.loading.set(true);
    this.error.set('');

    this.auth
      .register({
        name: this.name.trim(),
        email: this.email.trim(),
        phone: this.phone.trim(),
        password: this.password,
      })
      .subscribe({
        next: () => {
          this.loading.set(false);
          this.router.navigate(['/tracker']);
        },
        error: (err) => {
          this.error.set(err?.error?.message || 'Unable to create account.');
          this.loading.set(false);
        },
      });
  }
}
