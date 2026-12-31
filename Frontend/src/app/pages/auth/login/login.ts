import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../services/auth.service';
import { onCarImgError } from '../../../models/bmw.models';

@Component({
  selector: 'app-login',
  imports: [FormsModule, RouterLink],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly onCarImgError = onCarImgError;

  protected email = '';
  protected password = '';
  protected showPassword = false;
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');

  constructor() {
    if (this.route.snapshot.queryParamMap.get('reason') === 'admin_required') {
      this.notice.set('Administrator login is required to access the Admin Panel.');
    }
  }

  protected submit(): void {
    if (!this.email.trim() || !this.password) {
      this.error.set('Please enter your email and password.');
      return;
    }
    this.loading.set(true);
    this.error.set('');

    this.auth.login(this.email.trim(), this.password).subscribe({
      next: (res) => {
        this.loading.set(false);
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
        if (returnUrl) {
          this.router.navigateByUrl(returnUrl);
        } else if (res.user.role === 'admin') {
          this.router.navigate(['/admin']);
        } else {
          this.router.navigate(['/tracker']);
        }
      },
      error: (err) => {
        this.error.set(err?.error?.message || 'Invalid email or password.');
        this.loading.set(false);
      },
    });
  }
}
