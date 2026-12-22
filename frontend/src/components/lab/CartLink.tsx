import { Link } from 'react-router-dom'
import { ShoppingBag } from 'lucide-react'
import { useCart } from '@/lib/labCart'

export function CartLink() {
  const count = useCart().reduce((sum, item) => sum + item.quantity, 0)
  if (!count) return null
  return (
    <Link to="/labomaton/panier" className="inline-flex items-center gap-2 text-sm underline-offset-4 hover:underline shrink-0">
      <ShoppingBag className="h-4 w-4" />
      Panier ({count})
    </Link>
  )
}
