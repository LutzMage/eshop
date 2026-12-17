import { type FormEvent, useEffect, useRef, useState } from 'react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { Button } from '../../shared/Button';
import { useSaveCustomerMutation } from './checkoutApi';
import { type DeliveryDetails, deliveryDrafted, deliverySaved } from './checkoutSlice';
import { cleanDelivery, DEPARTMENTS, validateDelivery } from './delivery';
import { Step } from './Step';
import { FieldPair, SelectField, TextField } from './TextField';
import styles from './TextField.module.css';
import { useFieldChecks } from './useFieldChecks';

const EMPTY: DeliveryDetails = {
  fullName: '',
  email: '',
  phone: '',
  address: '',
  addressNotes: '',
  city: '',
  department: '',
};
const FORMAT = { phone: (value: string) => value.replace(/[^\d ]/g, '') };

/** Who receives the order and where. Only name, email and mobile go to the API. */
export function DeliveryStep() {
  const dispatch = useAppDispatch();
  const restored = useAppSelector((state) => state.checkout.delivery);
  const { fields, field, checkAll } = useFieldChecks(restored ?? EMPTY, validateDelivery, FORMAT);
  const [saveCustomer, { isLoading: busy }] = useSaveCustomerMutation();
  const [failure, setFailure] = useState<string>();
  const sending = useRef(false);

  // Each change goes to the store, and from there to the saved progress.
  useEffect(() => {
    if (fields !== (restored ?? EMPTY)) dispatch(deliveryDrafted(fields));
  }, [fields, restored, dispatch]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending.current) return;
    setFailure(undefined);
    if (!checkAll(event.currentTarget)) return;

    const delivery = cleanDelivery(fields);
    sending.current = true;
    try {
      const { fullName, email, phone } = delivery;
      const customer = await saveCustomer({ fullName, email, phone }).unwrap();
      dispatch(deliverySaved({ delivery, customerId: customer.id }));
    } catch (error) {
      // A 400 lists what the API refused, one message per field, each starting with its name.
      const { status, data } = error as { status?: unknown; data?: { message?: unknown } };
      const refused = status === 400 ? [data?.message].flat().map(String) : [];
      if (refused.some((message) => message.startsWith('email'))) {
        setFailure("This email wasn't accepted. Check it for a typo.");
      } else if (status === 400) {
        setFailure("We couldn't save these details. Check them and try again.");
      } else {
        setFailure("We couldn't save your details. Try again.");
      }
    } finally {
      sending.current = false;
    }
  };

  return (
    <Step
      number={2}
      title="Delivery details"
      onSubmit={submit}
      busy={busy}
      failure={failure}
      footer={
        <Button type="submit">{busy ? 'Saving your details…' : 'Continue to summary'}</Button>
      }
    >
      <TextField label="Full name" autoComplete="name" {...field('fullName')} />
      <TextField
        label="Email"
        type="email"
        autoComplete="email"
        spellCheck={false}
        {...field('email')}
      />
      <TextField
        label="Mobile"
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        {...field('phone')}
      />
      <TextField label="Address" autoComplete="address-line1" {...field('address')} />
      <TextField
        label={
          <>
            Apartment or notes <span className={styles.optional}>(optional)</span>
          </>
        }
        autoComplete="address-line2"
        {...field('addressNotes')}
      />
      <FieldPair>
        <TextField label="City" autoComplete="address-level2" {...field('city')} />
        <SelectField
          label="Department"
          autoComplete="address-level1"
          placeholder="Choose one"
          options={DEPARTMENTS}
          {...field('department')}
        />
      </FieldPair>
    </Step>
  );
}
