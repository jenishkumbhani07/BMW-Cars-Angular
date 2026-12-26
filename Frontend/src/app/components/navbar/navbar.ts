import { Component, ElementRef, HostListener, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { CompareService } from '../../services/compare.service';
import { SettingsService } from '../../services/settings.service';

@Component({
  selector: 'app-navbar',
  imports: [RouterLink, RouterLinkActive, FormsModule],
  templateUrl: './navbar.html',
  styleUrl: './navbar.css',
})
export class Navbar {
  protected readonly auth = inject(AuthService);
  protected readonly compare = inject(CompareService);
  protected readonly settings = inject(SettingsService);
  private readonly router = inject(Router);
  private readonly el = inject(ElementRef<HTMLElement>);

  protected readonly menuOpen = signal(false);
  protected readonly modelsOpen = signal(false);
  protected readonly currentUrl = signal(this.router.url);
  protected searchText = '';

  constructor() {
    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event) => {
        this.currentUrl.set(event.urlAfterRedirects);
      });
  }

  @HostListener('document:click', ['$event'])
  protected onDocClick(event: MouseEvent): void {
    if (!this.el.nativeElement.contains(event.target as Node)) {
      this.modelsOpen.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.closeAll();
  }

  protected isModelsActive(): boolean {
    const url = this.currentUrl();
    const [path, query = ''] = url.split('?');
    if (path !== '/fleet') return false;
    return !new URLSearchParams(query).get('category')?.toLowerCase().includes('electric');
  }

  protected isElectricActive(): boolean {
    const url = this.currentUrl();
    const [path, query = ''] = url.split('?');
    if (path !== '/fleet') return false;
    return new URLSearchParams(query).get('category')?.toLowerCase() === 'electric';
  }

  protected toggleMenu(): void {
    this.menuOpen.update((v) => !v);
  }

  protected toggleModels(): void {
    this.modelsOpen.update((v) => !v);
  }

  protected closeAll(): void {
    this.menuOpen.set(false);
    this.modelsOpen.set(false);
  }

  protected runSearch(): void {
    const q = this.searchText.trim();
    this.closeAll();
    this.router.navigate(['/fleet'], q ? { queryParams: { search: q } } : undefined);
  }

  protected logout(): void {
    this.auth.logout();
    this.closeAll();
    this.router.navigate(['/']);
  }
}
