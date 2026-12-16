import React from "react";
import { Link } from "react-router-dom";
import { Link2Off, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button/Button";
import styles from "./IdemResolveState.module.scss";

export const IdemResolveLoading: React.FC = () => (
  <div className={styles.card}>
    <Loader2 size={24} className={styles.spin} />
    <p className={styles.text}>Открываем страницу...</p>
  </div>
);

export interface IdemResolveErrorProps {
  message: string;
  fallbackTo?: "/profile" | "/profile/payments" | "/profile/services";
  fallbackLabel?: string;
}

export const IdemResolveError: React.FC<IdemResolveErrorProps> = ({
  message,
  fallbackTo = "/profile/payments",
  fallbackLabel = "К платежам",
}) => (
  <div className={styles.card} role="alert">
    <div className={styles.iconWrap}>
      <Link2Off size={24} />
    </div>
    <h3 className={styles.title}>{message}</h3>
    <p className={styles.text}>
      Возможно, ссылка устарела или ключ относится к другому действию. Откройте нужный
      раздел личного кабинета.
    </p>
    <Link to={fallbackTo}>
      <Button variant="secondary" size="md">
        {fallbackLabel}
      </Button>
    </Link>
  </div>
);
