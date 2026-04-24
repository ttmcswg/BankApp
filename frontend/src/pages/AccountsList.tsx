import {
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonList,
  IonPage,
  IonSpinner,
  IonText,
  IonTitle,
  IonToolbar
} from "@ionic/react";
import { useEffect, useMemo, useState } from "react";
import { useHistory } from "react-router-dom";
import { apiFetch } from "../api/client";

interface Account {
  id: string;
  owner_name: string;
  currency: string;
  balance: string;
  created_at: string;
}

function formatMoney(value: string, currency: string): string {
  return `${Number(value).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })} ${currency}`;
}

function formatDate(value: string): string {
  return new Date(value).toLocaleString();
}

export function AccountsList(): JSX.Element {
  const history = useHistory();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        setLoading(true);
        setError(null);
        const result = await apiFetch<Account[]>("/api/accounts");
        if (!active) {
          return;
        }
        setAccounts(result);
      } catch (fetchError) {
        if (!active) {
          return;
        }
        setError(fetchError instanceof Error ? fetchError.message : "Failed to load");
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const content = useMemo(() => {
    if (loading) {
      return (
        <div style={{ display: "flex", justifyContent: "center", marginTop: "2rem" }}>
          <IonSpinner name="crescent" />
        </div>
      );
    }

    if (error) {
      return (
        <IonText color="danger">
          <p>Failed to load accounts: {error}</p>
        </IonText>
      );
    }

    if (accounts.length === 0) {
      return (
        <IonText color="medium">
          <p>No accounts found yet.</p>
        </IonText>
      );
    }

    return (
      <IonList lines="none">
        {accounts.map((account) => (
          <IonCard
            key={account.id}
            button={true}
            onClick={() => history.push(`/accounts/${account.id}`)}
          >
            <IonCardHeader>
              <IonCardTitle>Owner: {account.owner_name}</IonCardTitle>
              <IonCardSubtitle>Currency: {account.currency}</IonCardSubtitle>
              <IonCardSubtitle>Created at: {formatDate(account.created_at)}</IonCardSubtitle>
            </IonCardHeader>
            <IonCardContent>
              <strong>{formatMoney(account.balance, account.currency)}</strong>
            </IonCardContent>
          </IonCard>
        ))}
      </IonList>
    );
  }, [accounts, error, history, loading]);

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Accounts</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">{content}</IonContent>
    </IonPage>
  );
}
