import { Routes } from '@angular/router';
import { authGuard, adminGuard, adminChildGuard } from './guards/auth.guard';
import { Home } from './pages/home/home';
import { Fleet } from './pages/fleet/fleet';
import { Tracker } from './pages/tracker/tracker';
import { Login } from './pages/auth/login/login';
import { Register } from './pages/auth/register/register';

const loadAdmin = () => import('./pages/admin/admin').then((m) => m.AdminDashboard);

export const routes: Routes = [
  { path: '', component: Home, title: 'BMW Motors — Sheer Driving Pleasure' },
  { path: 'fleet', component: Fleet, title: 'BMW Car Models & Fleet' },
  {
    path: '3d-studio',
    loadComponent: () => import('./pages/studio-3d/studio-3d').then((m) => m.Studio3dPage),
    title: '3D BMW Studio & Configurator',
  },
  {
    path: 'cars/:id',
    loadComponent: () => import('./pages/car-details/car-details').then((m) => m.CarDetailsPage),
    title: 'BMW Car Details & Paint Studio',
  },
  { path: 'compare', loadComponent: () => import('./pages/compare/compare').then((m) => m.Compare), title: 'Compare BMW Models' },
  { path: 'emi', loadComponent: () => import('./pages/emi/emi').then((m) => m.Emi), title: 'BMW EMI & Finance Calculator' },
  { path: 'emi-calculator', redirectTo: 'emi', pathMatch: 'full' },
  { path: 'test-drive', loadComponent: () => import('./pages/test-drive/test-drive').then((m) => m.TestDrivePage), title: 'VIP BMW Test Drive' },
  { path: 'pre-order', loadComponent: () => import('./pages/pre-order/pre-order').then((m) => m.PreOrderPage), title: 'Pre-Order Your BMW' },
  { path: 'services', loadComponent: () => import('./pages/services/services').then((m) => m.ServicesPage), title: 'BMW Care & Workshop Services' },
  { path: 'reviews', loadComponent: () => import('./pages/reviews/reviews').then((m) => m.ReviewsPage), title: 'Owner Reviews — BMW Motors' },
  { path: 'contact', loadComponent: () => import('./pages/contact/contact').then((m) => m.ContactPage), title: 'Contact BMW Motors' },
  { path: 'about', loadComponent: () => import('./pages/about/about').then((m) => m.AboutPage), title: 'About BMW Motors' },
  { path: 'tracker', component: Tracker, canActivate: [authGuard], title: 'My Tracker & Profile — BMW' },
  { path: 'login', component: Login, title: 'Sign In — BMW Motors' },
  { path: 'register', component: Register, title: 'Create Account — BMW Motors' },
  {
    path: 'admin',
    canActivate: [adminGuard],
    canActivateChild: [adminChildGuard],
    title: 'Showroom Operations & Control — BMW Admin',
    children: [
      { path: '', loadComponent: loadAdmin, data: { section: 'dashboard' } },
      { path: 'cars', loadComponent: loadAdmin, data: { section: 'cars' } },
      { path: 'spotlight', loadComponent: loadAdmin, data: { section: 'spotlight' } },
      { path: 'bookings', loadComponent: loadAdmin, data: { section: 'bookings' } },
      { path: 'services', loadComponent: loadAdmin, data: { section: 'services' } },
      { path: 'variants', loadComponent: loadAdmin, data: { section: 'variants' } },
      { path: 'categories', loadComponent: loadAdmin, data: { section: 'categories' } },
      { path: 'users', loadComponent: loadAdmin, data: { section: 'users' } },
      { path: 'images', loadComponent: loadAdmin, data: { section: 'images' } },
      { path: 'enquiries', loadComponent: loadAdmin, data: { section: 'enquiries' } },
      { path: 'test-drives', loadComponent: loadAdmin, data: { section: 'test-drives' } },
      { path: 'reviews', loadComponent: loadAdmin, data: { section: 'reviews' } },
      { path: 'profile', loadComponent: loadAdmin, data: { section: 'profile' } },
      { path: 'settings', loadComponent: loadAdmin, data: { section: 'settings' } },
      { path: '**', redirectTo: '' },
    ],
  },
  { path: '**', redirectTo: '' },
];
