import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EvolutionComponent } from './evolution';
import { appConfig } from '../../app.config';

describe('Evolution', () => {
  let component: EvolutionComponent;
  let fixture: ComponentFixture<EvolutionComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EvolutionComponent],
      providers: appConfig.providers,
    }).compileComponents();

    fixture = TestBed.createComponent(EvolutionComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
