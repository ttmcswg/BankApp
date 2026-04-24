import {
  IonBackButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonList,
  IonPage,
  IonSpinner,
  IonText,
  IonTitle,
  IonToolbar
} from "@ionic/react";
import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { apiFetch } from "../api/client";

interface Account {
  id: string;
  owner_name: string;
  currency: string;
  balance: string;
  created_at: string;
}

interface Transaction {
  id: string;
  type: "CREDIT" | "DEBIT";
  amount: string;
  description: string;
  created_at: string;
}

function formatMoney(value: string, currency: string): string {
  return `${Number(value).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })} ${currency}`;
}

export function AccountTransactions(): JSX.Element {
  const { id } = useParams<{ id: string }>();
  const [account, setAccount] = useState<Account | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        setLoading(true);
        setError(null);

        const [accountResult, txResult] = await Promise.all([
          apiFetch<Account>(`/api/accounts/${id}`),
          apiFetch<Transaction[]>(`/api/accounts/${id}/transactions`)
        ]);

        if (!active) {
          return;
        }
        setAccount(accountResult);
        setTransactions(txResult);
      } catch (fetchError) {
        if (!active) {
          return;
        }
        setError(
          fetchError instanceof Error ? fetchError.message : "Failed to load account"
        );
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [id]);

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
          <p>Failed to load account details: {error}</p>
        </IonText>
      );
    }

    if (!account) {
      return (
        <IonText color="medium">
          <p>Account not found.</p>
        </IonText>
      );
    }

    return (
      <>
        <IonCard>
          <IonCardHeader>
            <IonCardTitle>{account.owner_name}</IonCardTitle>
            <IonCardSubtitle>{account.currency}</IonCardSubtitle>
          </IonCardHeader>
          <IonCardContent>
            Current Balance: <strong>{formatMoney(account.balance, account.currency)}</strong>
          </IonCardContent>
        </IonCard>

        <IonList>
          {transactions.map((transaction) => {
            const isCredit = transaction.type === "CREDIT";
            const color = isCredit ? "success" : "danger";
            const sign = isCredit ? "+" : "-";
            return (
              <IonItem key={transaction.id}>
                <IonLabel>
                  <h2>
                    <IonText color={color}>{transaction.type}</IonText> -{" "}
                    {transaction.description}
                  </h2>
                  <p>{new Date(transaction.created_at).toLocaleString()}</p>
                </IonLabel>
                <IonText color={color}>
                  {sign}
                  {Number(transaction.amount).toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2
                  })}{" "}
                  {account.currency}
                </IonText>
              </IonItem>
            );
          })}
          {transactions.length === 0 && (
            <IonItem>
              <IonLabel color="medium">No transactions yet.</IonLabel>
            </IonItem>
          )}
        </IonList>
      </>
    );
  }, [account, error, loading, transactions]);

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/" />
          </IonButtons>
          <IonTitle>Account Transactions</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">{content}</IonContent>
    </IonPage>
  );
}
