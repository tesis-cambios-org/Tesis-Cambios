import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowDown } from 'lucide-react';
import { Link } from 'react-router';
import { publicCatalog, type PublicVet } from '../../services/public-catalog';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { PublicImage, DemoNote } from './PublicComponents';

function StoryProfile({ vet, number }: { vet: PublicVet; number: number }) {
  return (
    <article className="story-profile">
      <div className="story-portrait">
        <PublicImage
          name={vet.image}
          alt={`Retrato ilustrativo del perfil de demostración de ${vet.name}`}
        />
        <span>Perfil e imagen de demostración</span>
      </div>
      <div className="story-copy">
        <span className="eyebrow">{String(number + 1).padStart(2, '0')} / Nuestro equipo</span>
        <h3>{vet.name}</h3>
        <p className="story-specialty">{vet.specialty}</p>
        <p>{vet.biography}</p>
        <Link className="text-link" to={`/equipo/${vet.slug}`}>
          Conocer su perfil <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
export function VetStory() {
  const desktop = useMediaQuery('(min-width: 1024px)');
  const enoughHeight = useMediaQuery('(min-height: 600px)');
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const animated = desktop && enoughHeight && !reducedMotion;
  const track = useRef<HTMLDivElement>(null);
  const progressBar = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const vets = publicCatalog.vets;
  useEffect(() => {
    if (!animated) return;
    let frame = 0;
    function measure() {
      frame = 0;
      const element = track.current;
      if (!element) return;
      const rect = element.getBoundingClientRect();
      const panel = element.querySelector<HTMLElement>('.story-pin');
      const top = Number.parseFloat(getComputedStyle(element).getPropertyValue('--story-top'));
      const distance = element.offsetHeight - (panel?.offsetHeight ?? 0);
      const progress = Math.max(0, Math.min(1, (top - rect.top) / Math.max(1, distance)));
      setActive((previous) => {
        const next = Math.min(vets.length - 1, Math.floor(progress * vets.length));
        return previous === next ? previous : next;
      });
      if (progressBar.current) progressBar.current.style.transform = `scaleX(${progress})`;
    }
    function schedule() {
      if (!frame) frame = window.requestAnimationFrame(measure);
    }
    measure();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [animated, vets.length]);
  function select(index: number) {
    const element = track.current;
    const panel = element?.querySelector<HTMLElement>('.story-pin');
    if (!element || !panel) return;
    const top = Number.parseFloat(getComputedStyle(element).getPropertyValue('--story-top'));
    const distance = element.offsetHeight - panel.offsetHeight;
    window.scrollTo({
      top:
        window.scrollY +
        element.getBoundingClientRect().top -
        top +
        ((index + 0.25) / vets.length) * distance,
      behavior: 'smooth',
    });
  }
  return (
    <section
      className="team-story section"
      aria-labelledby="team-story-title"
      data-story-mode={animated ? 'scroll' : 'static'}
    >
      <div className="container section-heading">
        <div>
          <span className="eyebrow">Personas que acompañan el cuidado</span>
          <h2 id="team-story-title">Conoce a nuestro equipo.</h2>
        </div>
        <Link className="text-link" to="/equipo">
          Ver todo el equipo <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </div>
      <div className="container">
        <DemoNote>Nombres, perfiles y retratos de demostración; pendientes de validación.</DemoNote>
      </div>
      {animated ? (
        <div
          className="story-track container"
          ref={track}
          data-active={active}
          style={{ height: `${100 + (vets.length - 1) * 80}vh` }}
        >
          <div className="story-pin">
            <div className="story-stage">
              {vets.map((vet, index) => (
                <div className="story-slide" key={vet.slug} hidden={active !== index}>
                  <StoryProfile vet={vet} number={index} />
                </div>
              ))}
            </div>
            <div className="story-navigation">
              <span className="story-hint">
                <ArrowDown size={16} aria-hidden="true" /> Desplázate para conocerlos
              </span>
              <div aria-label="Elegir perfil del equipo">
                {vets.map((vet, index) => (
                  <button
                    key={vet.slug}
                    onClick={() => select(index)}
                    aria-label={`Ver perfil ${index + 1}: ${vet.name}`}
                    aria-current={active === index ? 'step' : undefined}
                  >
                    {String(index + 1).padStart(2, '0')}
                  </button>
                ))}
              </div>
            </div>
            <div className="story-progress" aria-hidden="true">
              <div ref={progressBar} />
            </div>
          </div>
        </div>
      ) : (
        <div className="container story-static">
          {vets.map((vet, number) => (
            <StoryProfile key={vet.slug} vet={vet} number={number} />
          ))}
        </div>
      )}
    </section>
  );
}
