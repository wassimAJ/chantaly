import { renderToString } from 'react-dom/server'
import Storefront from '../src/Storefront.jsx'

export function render(props) {
  return renderToString(<Storefront {...props} />)
}
