import { Header } from './app/Header';
import { ProductPage } from './features/catalog/ProductPage';
import { CheckoutModal } from './features/checkout/CheckoutModal';

export default function App() {
  return (
    <>
      <Header />
      <ProductPage />
      <CheckoutModal />
    </>
  );
}
