import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, ArrowUpRight } from 'lucide-react';
import { ButtonLink } from '../../components/ui/Button';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { PublicImage } from './PublicComponents';

const slides = [
  {
    image: 'hero-dog',
    title: 'Cada vida merece el mejor cuidado.',
    description: 'Atención veterinaria para acompañar el bienestar de tus mascotas.',
  },
  {
    image: 'hero-cat',
    title: 'Cuidar hoy es proteger su mañana.',
    description: 'Acompañamos la salud de tu mascota en cada etapa de su vida.',
  },
  {
    image: 'hero-rabbit',
    title: 'Bienestar en cada etapa de su vida.',
    description: 'Conoce nuestros servicios y encuentra la atención adecuada para tu mascota.',
  },
] as const;
export function HeroCarousel() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [visible, setVisible] = useState(true);
  const pointerWillPause = useRef(false);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const rotating = !paused && !hovered && visible && !reducedMotion;
  const slide = slides[index] ?? slides[0];
  useEffect(() => {
    const update = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  useEffect(() => {
    if (!rotating) return;
    const timer = window.setTimeout(() => setIndex((value) => (value + 1) % slides.length), 7000);
    return () => window.clearTimeout(timer);
  }, [index, rotating]);
  function move(direction: number) {
    setPaused(true);
    setIndex((value) => (value + direction + slides.length) % slides.length);
  }
  return (
    <section
      className="page-banner page-banner--hero public-hero"
      aria-roledescription="carrusel"
      aria-label="Cuidado de tus mascotas"
      data-slide={index}
      data-rotating={rotating}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setPaused(true)}
    >
      <div className="hero-photos" aria-hidden="true">
        {slides.map((slide, position) => (
          <div className={`hero-photo ${position === index ? 'is-current' : ''}`} key={slide.image}>
            <PublicImage name={slide.image} alt="" eager={position === 0} sizes="100vw" />
          </div>
        ))}
      </div>
      <div className="container page-banner__content hero-content">
        <span className="hero-eyebrow">Clínica y Farmacia Veterinaria · El Flaco</span>
        <div className="hero-copy" aria-live={rotating ? 'off' : 'polite'} aria-atomic="true">
          <h1>{slide.title}</h1>
          <p>{slide.description}</p>
        </div>
        <div className="button-group">
          <ButtonLink to="/agendar">
            Agendar una cita <ArrowUpRight size={18} aria-hidden="true" />
          </ButtonLink>
          <ButtonLink variant="secondary" to="/servicios">
            Conocer servicios
          </ButtonLink>
        </div>
        <div className="hero-controls">
          <span className="hero-count" aria-hidden="true">
            0{index + 1}
            <span> / 03</span>
          </span>
          <div className="hero-controls__buttons">
            <button onClick={() => move(-1)} aria-label="Imagen anterior">
              <ChevronLeft aria-hidden="true" />
            </button>
            <button onClick={() => move(1)} aria-label="Imagen siguiente">
              <ChevronRight aria-hidden="true" />
            </button>
            <button
              data-rotation-control
              disabled={reducedMotion}
              // Record pointer intent before focus pauses rotation; keyboard activation uses current state.
              onPointerDown={() => {
                pointerWillPause.current = !paused;
              }}
              onClick={(event) =>
                setPaused((value) => (event.detail > 0 ? pointerWillPause.current : !value))
              }
              aria-label={
                reducedMotion
                  ? 'Presentación automática desactivada por movimiento reducido'
                  : paused
                    ? 'Reanudar presentación'
                    : 'Pausar presentación'
              }
            >
              {paused || reducedMotion ? (
                <Play size={17} aria-hidden="true" />
              ) : (
                <Pause size={17} aria-hidden="true" />
              )}
            </button>
          </div>
          <span className="hero-caption">Imagen ilustrativa</span>
        </div>
      </div>
    </section>
  );
}
