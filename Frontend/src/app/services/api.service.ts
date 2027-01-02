import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import {
  Booking,
  Car,
  CategoryItem,
  DashboardStatsResponse,
  Enquiry,
  ReviewItem,
  ServiceBooking,
  SystemSettings,
  TestDrive,
  User,
  Variant,
} from '../models/bmw.models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = 'http://localhost:5000/api';

  // ---------------- CARS (/api/cars) ----------------
  getCars(params?: { search?: string; category?: string; series?: string; featured?: boolean }): Observable<Car[]> {
    let httpParams = new HttpParams();
    if (params?.search?.trim()) httpParams = httpParams.set('search', params.search.trim());
    if (params?.category && params.category !== 'All') {
      httpParams = httpParams.set('category', params.category);
    }
    if (params?.series && params.series !== 'All') {
      httpParams = httpParams.set('series', params.series);
    }
    if (params?.featured) {
      httpParams = httpParams.set('featured', 'true');
    }
    return this.http.get<Car[]>(`${this.baseUrl}/cars`, { params: httpParams });
  }

  updateSpotlightOrder(orderedIds: string[]): Observable<{ message: string; cars: Car[] }> {
    return this.http.put<{ message: string; cars: Car[] }>(
      `${this.baseUrl}/cars/spotlight/order`,
      { orderedIds }
    );
  }

  getCarById(id: string): Observable<Car> {
    return this.http.get<Car>(`${this.baseUrl}/cars/${id}`);
  }

  createCar(payload: Partial<Car> | FormData): Observable<Car> {
    return this.http
      .post<{ message: string; car: Car }>(`${this.baseUrl}/cars`, payload)
      .pipe(map((res) => res.car));
  }

  updateCar(id: string, payload: Partial<Car> | FormData): Observable<Car> {
    return this.http
      .put<{ message: string; car: Car }>(`${this.baseUrl}/cars/${id}`, payload)
      .pipe(map((res) => res.car));
  }

  deleteCar(id: string): Observable<{ message: string; id: string }> {
    return this.http.delete<{ message: string; id: string }>(`${this.baseUrl}/cars/${id}`);
  }

  uploadCarImage(file: File): Observable<{ message: string; imageUrl: string; filename: string; size: number }> {
    const fd = new FormData();
    fd.append('image', file, file.name);
    return this.http.post<{ message: string; imageUrl: string; filename: string; size: number }>(
      `${this.baseUrl}/upload/image`,
      fd
    );
  }

  // ---------------- TEST DRIVES (/api/test-drives) ----------------
  getTestDrives(params?: {
    status?: string;
    email?: string;
    phone?: string;
    passId?: string;
    search?: string;
  }): Observable<TestDrive[]> {
    let httpParams = new HttpParams();
    if (params?.status && params.status !== 'All') httpParams = httpParams.set('status', params.status);
    if (params?.email?.trim()) httpParams = httpParams.set('email', params.email.trim());
    if (params?.phone?.trim()) httpParams = httpParams.set('phone', params.phone.trim());
    if (params?.passId?.trim()) httpParams = httpParams.set('passId', params.passId.trim());
    if (params?.search?.trim()) httpParams = httpParams.set('search', params.search.trim());
    return this.http.get<TestDrive[]>(`${this.baseUrl}/test-drives`, { params: httpParams });
  }

  createTestDrive(payload: {
    driverName: string;
    driverEmail: string;
    driverPhone: string;
    carId?: string;
    carName: string;
    carSeries?: string;
    dealership: string;
    date: string;
    timeSlot: string;
    driveMode?: string;
    specialRequests?: string;
  }): Observable<TestDrive> {
    return this.http
      .post<{ message: string; testDrive: TestDrive }>(`${this.baseUrl}/test-drives`, payload)
      .pipe(map((res) => res.testDrive));
  }

  updateTestDriveStatus(id: string, status: string): Observable<TestDrive> {
    return this.http
      .put<{ message: string; testDrive: TestDrive }>(`${this.baseUrl}/test-drives/${id}`, { status })
      .pipe(map((res) => res.testDrive));
  }

  deleteTestDrive(id: string): Observable<{ message: string; id: string }> {
    return this.http.delete<{ message: string; id: string }>(`${this.baseUrl}/test-drives/${id}`);
  }

  // ---------------- BOOKINGS / PRE-ORDERS (/api/bookings) ----------------
  getBookings(params?: { status?: string; email?: string; userId?: string }): Observable<Booking[]> {
    let httpParams = new HttpParams();
    if (params?.status && params.status !== 'All') httpParams = httpParams.set('status', params.status);
    if (params?.email?.trim()) httpParams = httpParams.set('email', params.email.trim());
    if (params?.userId?.trim()) httpParams = httpParams.set('userId', params.userId.trim());
    return this.http.get<Booking[]>(`${this.baseUrl}/bookings`, { params: httpParams });
  }

  createBooking(payload: {
    carId?: string;
    carName: string;
    price: string;
    tokenAmount?: number;
    name: string;
    phone: string;
    email: string;
    dealership: string;
    paymentOption?: string;
    paintColor?: string;
    userId?: string;
  }): Observable<Booking> {
    return this.http
      .post<{ booking?: Booking } & Booking>(`${this.baseUrl}/bookings`, payload)
      .pipe(map((res) => res.booking || res));
  }

  updateBookingStatus(id: string, status: string): Observable<Booking> {
    return this.http
      .put<{ booking?: Booking } & Booking>(`${this.baseUrl}/bookings/${id}`, { status })
      .pipe(map((res) => res.booking || res));
  }

  deleteBooking(id: string): Observable<{ message: string; id: string }> {
    return this.http.delete<{ message: string; id: string }>(`${this.baseUrl}/bookings/${id}`);
  }

  // ---------------- ENQUIRIES / CONTACTS (/api/enquiries) ----------------
  getEnquiries(status?: string): Observable<Enquiry[]> {
    let httpParams = new HttpParams();
    if (status && status !== 'All') httpParams = httpParams.set('status', status);
    return this.http.get<Enquiry[]>(`${this.baseUrl}/enquiries`, { params: httpParams });
  }

  createEnquiry(payload: {
    fullName: string;
    email: string;
    phone?: string;
    inquiryType?: string;
    preferredContact?: string;
    message: string;
  }): Observable<Enquiry> {
    return this.http
      .post<{ message: string; enquiry: Enquiry }>(`${this.baseUrl}/enquiries`, payload)
      .pipe(map((res) => res.enquiry));
  }

  updateEnquiryStatus(id: string, status: string): Observable<Enquiry> {
    return this.http
      .put<{ message: string; enquiry: Enquiry }>(`${this.baseUrl}/enquiries/${id}`, { status })
      .pipe(map((res) => res.enquiry));
  }

  deleteEnquiry(id: string): Observable<{ message: string; id: string }> {
    return this.http.delete<{ message: string; id: string }>(`${this.baseUrl}/enquiries/${id}`);
  }

  // ---------------- STATS (/api/stats/dashboard) ----------------
  getDashboardStats(): Observable<DashboardStatsResponse> {
    return this.http.get<DashboardStatsResponse>(`${this.baseUrl}/stats/dashboard`);
  }

  // ---------------- SERVICES (/api/services) ----------------
  getServices(params?: { status?: string; email?: string; userId?: string }): Observable<ServiceBooking[]> {
    let httpParams = new HttpParams();
    if (params?.status && params.status !== 'All') httpParams = httpParams.set('status', params.status);
    if (params?.email?.trim()) httpParams = httpParams.set('email', params.email.trim());
    if (params?.userId?.trim()) httpParams = httpParams.set('userId', params.userId.trim());
    return this.http.get<ServiceBooking[]>(`${this.baseUrl}/services`, { params: httpParams });
  }

  createServiceBooking(payload: Partial<ServiceBooking>): Observable<ServiceBooking> {
    return this.http
      .post<{ booking?: ServiceBooking } & ServiceBooking>(`${this.baseUrl}/services`, payload)
      .pipe(map((res) => res.booking || res));
  }

  updateServiceStatus(id: string, status: string): Observable<ServiceBooking> {
    return this.http
      .put<{ booking: ServiceBooking }>(`${this.baseUrl}/services/${id}/status`, { status })
      .pipe(map((res) => res.booking));
  }

  deleteServiceBooking(id: string): Observable<{ message: string; id: string }> {
    return this.http.delete<{ message: string; id: string }>(`${this.baseUrl}/services/${id}`);
  }

  // ---------------- VARIANTS (/api/variants) ----------------
  getVariants(): Observable<Variant[]> {
    return this.http.get<Variant[]>(`${this.baseUrl}/variants`);
  }

  createVariant(payload: Partial<Variant>): Observable<Variant> {
    return this.http
      .post<{ variant: Variant }>(`${this.baseUrl}/variants`, payload)
      .pipe(map((res) => res.variant));
  }

  updateVariant(id: string, payload: Partial<Variant>): Observable<Variant> {
    return this.http
      .put<{ variant: Variant }>(`${this.baseUrl}/variants/${id}`, payload)
      .pipe(map((res) => res.variant));
  }

  deleteVariant(id: string): Observable<{ message: string; id: string }> {
    return this.http.delete<{ message: string; id: string }>(`${this.baseUrl}/variants/${id}`);
  }

  // ---------------- CATEGORIES (/api/categories) ----------------
  getCategories(): Observable<CategoryItem[]> {
    return this.http.get<CategoryItem[]>(`${this.baseUrl}/categories`);
  }

  createCategory(payload: Partial<CategoryItem>): Observable<CategoryItem> {
    return this.http
      .post<{ category: CategoryItem }>(`${this.baseUrl}/categories`, payload)
      .pipe(map((res) => res.category));
  }

  updateCategory(id: string, payload: Partial<CategoryItem>): Observable<CategoryItem> {
    return this.http
      .put<{ category: CategoryItem }>(`${this.baseUrl}/categories/${id}`, payload)
      .pipe(map((res) => res.category));
  }

  deleteCategory(id: string): Observable<{ message: string; id: string }> {
    return this.http.delete<{ message: string; id: string }>(`${this.baseUrl}/categories/${id}`);
  }

  // ---------------- USERS (/api/users) ----------------
  // Strips password field client-side so plaintext passwords never enter UI components.
  getUsers(): Observable<User[]> {
    return this.http.get<Array<Partial<User> & { _id?: string; id?: string }>>(`${this.baseUrl}/users`).pipe(
      map((rows) =>
        rows.map((u) => {
          const rid = String(u.id || u._id || '');
          return {
            id: rid,
            _id: rid,
            name: u.name || '',
            email: u.email || '',
            phone: u.phone || '',
            role: u.role === 'admin' ? 'admin' : 'customer',
            status: u.status || 'Active',
          };
        })
      )
    );
  }

  updateUser(id: string, payload: { name?: string; phone?: string; status?: string }): Observable<User> {
    return this.http
      .put<{ user: Partial<User> }>(`${this.baseUrl}/users/${id}`, payload)
      .pipe(
        map(({ user }) => {
          const rid = String(user.id || user._id || id);
          return {
            id: rid,
            _id: rid,
            name: user.name || '',
            email: user.email || '',
            phone: user.phone || '',
            role: user.role === 'admin' ? 'admin' : 'customer',
            status: user.status || 'Active',
          };
        })
      );
  }

  deleteUser(id: string): Observable<{ message: string; id: string }> {
    return this.http.delete<{ message: string; id: string }>(`${this.baseUrl}/users/${id}`);
  }

  // ---------------- REVIEWS (/api/reviews) ----------------
  getReviews(status?: string): Observable<ReviewItem[]> {
    let httpParams = new HttpParams();
    if (status && status !== 'All') httpParams = httpParams.set('status', status);
    return this.http.get<ReviewItem[]>(`${this.baseUrl}/reviews`, { params: httpParams });
  }

  createReview(payload: {
    userName: string;
    userEmail?: string;
    carModel: string;
    rating: number;
    reviewText: string;
  }): Observable<ReviewItem> {
    return this.http
      .post<{ review: ReviewItem }>(`${this.baseUrl}/reviews`, payload)
      .pipe(map((res) => res.review));
  }

  updateReviewStatus(id: string, status: string): Observable<ReviewItem> {
    return this.http
      .put<{ review: ReviewItem }>(`${this.baseUrl}/reviews/${id}`, { status })
      .pipe(map((res) => res.review));
  }

  deleteReview(id: string): Observable<{ message: string; id: string }> {
    return this.http.delete<{ message: string; id: string }>(`${this.baseUrl}/reviews/${id}`);
  }

  // ---------------- SETTINGS (/api/settings) ----------------
  getSettings(): Observable<SystemSettings> {
    return this.http.get<SystemSettings>(`${this.baseUrl}/settings`);
  }

  updateSettings(payload: Partial<SystemSettings>): Observable<SystemSettings> {
    return this.http
      .put<{ settings: SystemSettings }>(`${this.baseUrl}/settings`, payload)
      .pipe(map((res) => res.settings));
  }
}
