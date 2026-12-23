import { Link } from 'react-router-dom'
import { useGallery } from '@/lib/gallery'

const links = [
  { to: '/galerie', label: 'La galerie' },
  { to: '/artistes', label: 'Artistes' },
  { to: '/editions', label: 'Éditions' },
  { to: '/evenements', label: 'Événements' },
  { to: '/actualites', label: 'Actualités' },
  { to: '/contact', label: 'Contact' },
]

export function Footer() {
  const gallery = useGallery()
  return (
    <footer className="border-t mt-12 text-sm text-muted-foreground">
      <div className="container py-12 grid grid-cols-2 md:grid-cols-4 gap-8">
        <address className="not-italic">
          <Link to="/" className="font-serif text-base text-foreground">{gallery.name}</Link>
          <p className="mt-2">{gallery.street}<br />{gallery.city}</p>
        </address>
        <div>
          <p className="text-foreground mb-2">Ouverture</p>
          <p>{gallery.opening.map((line) => <span key={line} className="block">{line}</span>)}</p>
        </div>
        <ul className="space-y-1">
          {links.map((link) => (
            <li key={link.to}><Link to={link.to} className="hover:text-foreground">{link.label}</Link></li>
          ))}
        </ul>
        <ul className="space-y-1">
          {gallery.phone && <li><a href={gallery.phoneHref} className="hover:text-foreground">{gallery.phone}</a></li>}
          {gallery.instagram && <li><a href={gallery.instagram} target="_blank" rel="noopener noreferrer" className="hover:text-foreground">Instagram</a></li>}
          {gallery.facebook && <li><a href={gallery.facebook} target="_blank" rel="noopener noreferrer" className="hover:text-foreground">Facebook</a></li>}
          <li><Link to="/labomaton" className="hover:text-foreground">Labomaton</Link></li>
        </ul>
      </div>
      <p className="container pb-8">© {new Date().getFullYear()} {gallery.name}</p>
    </footer>
  )
}
