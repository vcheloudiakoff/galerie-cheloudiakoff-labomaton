import { createContext, useContext } from 'react'

/** Coordonnées modifiables dans Admin > Réglages. Un champ vide n'est pas affiché. */
export type GallerySettings = {
  street: string
  city: string
  email: string
  phone: string
  days: string
  hours: string
  appointment: string
  instagram: string
  facebook: string
}

/** Affichées le temps du chargement, ou si le serveur ne répond pas. */
export const defaultSettings: GallerySettings = {
  street: '1 bis rue des Capucins',
  city: '90000 Belfort',
  email: 'cheloudiakoff@gmail.com',
  phone: '+33 (0)3 84 22 64 16',
  days: 'Jeudi, vendredi, samedi',
  hours: '10h – 12h et 14h – 18h',
  appointment: 'et sur rendez-vous',
  instagram: 'https://www.instagram.com/cheloudiakoff/',
  facebook: 'https://www.facebook.com/Galerie-Cheloudiakoff-198761606835402',
}

export const GalleryContext = createContext(defaultSettings)

export function useGallery() {
  const settings = useContext(GalleryContext)
  return {
    ...settings,
    name: 'Galerie Cheloudiakoff',
    phoneHref: `tel:${settings.phone.replace('(0)', '').replace(/[^+\d]/g, '')}`,
    mapUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${settings.street} ${settings.city}`)}`,
    opening: [settings.days, settings.hours, settings.appointment].filter(Boolean),
  }
}
