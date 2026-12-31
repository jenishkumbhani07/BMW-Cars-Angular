import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SettingsService } from '../../services/settings.service';
import { onCarImgError } from '../../models/bmw.models';

@Component({
  selector: 'app-about',
  imports: [RouterLink],
  templateUrl: './about.html',
  styleUrl: './about.css',
})
export class AboutPage {
  protected readonly settings = inject(SettingsService);
  protected readonly onCarImgError = onCarImgError;
}
