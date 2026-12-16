import React, { useEffect, useMemo, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  KeyRound,
  Loader2,
  Lock,
  ShoppingBag,
} from "lucide-react";
import { ApiError } from "@/api/client";
import { getService as getCatalogService } from "@/api/endpoints/catalog";
import {
  getOperation,
  getPaymentById,
  getServiceById,
} from "@/api/endpoints/user";
import type { Operation, PaymentInvoice } from "@/api/types";
import { useAuth } from "@/hooks/use-auth";
import { useCopy } from "@/hooks/use-copy";
import { useIdemAlias } from "@/hooks/use-idem-alias";
import { useClientLayout } from "@/components/layout/AppLayout";
import {
  IdemResolveError,
  IdemResolveLoading,
} from "@/components/common/IdemResolveState";
import { Badge } from "@/components/ui/Badge/Badge";
import { Button } from "@/components/ui/Button/Button";
import { Skeleton } from "@/components/motion";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import {
  extractInstruction,
  extractOrderChips,
  extractSecretValue,
} from "@/lib/service-display";
import styles from "./OrderPage.module.scss";

const PAYMENT_TARGET_LABEL: Record<string, string> = {
  balance: "Пополнение баланса",
  service: "Покупка услуги",
  renew: "Продление услуги",
  upgrade: "Апгрейд услуги",
};

const PAYMENT_STATUS_LABEL: Record<string, string> = {
  pending: "Ожидает оплаты",
  paid: "Оплачен",
  review: "На проверке",
  refunding: "Возврат средств",
  refunded: "Возврат выполнен",
  failed: "Ошибка",
  cancelled: "Отменён",
};

const SERVICE_STATUS_LABEL: Record<string, string> = {
  pending: "Создаётся",
  provisioning: "Настраивается",
  active: "Активна",
  frozen: "Заморожена",
  stopped: "Остановлена",
  expired: "Истекла",
  failed: "Ошибка",
  cancelled: "Отменена",
};

function isConvertedPayment(p: PaymentInvoice): boolean {
  return Boolean(
    p.base_amount != null &&
      p.base_currency &&
      p.base_currency.toUpperCase() !== p.currency.toUpperCase()
  );
}

function paymentStatusVariant(
  status: string
): "success" | "warning" | "danger" | "muted" | "default" {
  if (status === "paid") return "success";
  if (status === "pending" || status === "review" || status === "refunding") return "warning";
  if (status === "failed") return "danger";
  if (status === "cancelled" || status === "refunded") return "muted";
  return "default";
}

function serviceStatusVariant(
  status: string
): "success" | "warning" | "danger" | "muted" | "default" {
  if (status === "active") return "success";
  if (status === "pending" || status === "provisioning") return "warning";
  if (status === "failed") return "danger";
  if (["cancelled", "expired", "frozen", "stopped"].includes(status)) return "muted";
  return "default";
}

async function loadPayment(id: number): Promise<PaymentInvoice> {
  return getPaymentById(id);
}

function operationError(op: Operation | undefined): string | null {
  if (!op) return null;
  if (op.error_message) return op.error_message;
  if (op.error_code) return op.error_code;
  return null;
}

export const OrderPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const rawId = (searchParams.get("id") || "").trim();
  const hasIdParam = Boolean(rawId);
  const paymentId = /^\d+$/.test(rawId) ? Number(rawId) : null;
  const alias = useIdemAlias("order", hasIdParam);
  const { refreshUser } = useAuth();
  const { eventsConnected } = useClientLayout();
  const { copy, copiedKey } = useCopy();
  const paidRef = useRef<number | null>(null);

  const paymentQuery = useQuery({
    queryKey: ["user-payment", paymentId],
    queryFn: () => loadPayment(paymentId as number),
    enabled: paymentId !== null && !alias.resolving,
    retry: false,
    refetchInterval: (q) => {
      const st = q.state.data?.status;
      if (st === "pending" || st === "refunding") {
        return eventsConnected ? 5000 : 3000;
      }
      return false;
    },
  });

  const payment = paymentQuery.data;
  const operationId = payment?.operation_id ?? null;
  const operationQuery = useQuery({
    queryKey: ["user-operation", operationId],
    queryFn: () => getOperation(operationId as number),
    enabled:
      typeof operationId === "number" &&
      payment !== undefined &&
      payment.status !== "paid" &&
      payment.status !== "refunded",
    retry: false,
    refetchInterval: (q) => {
      const st = q.state.data?.status;
      return st === "pending" || st === "processing"
        ? eventsConnected
          ? 5000
          : 2000
        : false;
    },
  });

  const linkedOrderId = payment?.user_svc_id ?? null;
  const serviceQuery = useQuery({
    queryKey: ["user-service", linkedOrderId],
    queryFn: () => getServiceById(linkedOrderId as number),
    enabled: typeof linkedOrderId === "number" && !alias.resolving,
    retry: false,
    refetchInterval: (q) => {
      const st = q.state.data?.status;
      return st === "pending" || st === "provisioning"
        ? eventsConnected
          ? 5000
          : 2000
        : false;
    },
  });

  const service = serviceQuery.data;
  const catalogServiceId = service?.service_id ?? null;
  const catalogQuery = useQuery({
    queryKey: ["catalog-service-detail", catalogServiceId],
    queryFn: async () => {
      try {
        return await getCatalogService(catalogServiceId as number);
      } catch {
        return null;
      }
    },
    enabled: typeof catalogServiceId === "number",
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!payment) return;
    if ((payment.status === "paid" || payment.status === "refunded") && paidRef.current !== payment.id) {
      paidRef.current = payment.id;
      void refreshUser();
    }
  }, [payment, refreshUser]);

  const serviceTitle = useMemo(() => {
    if (!service && !catalogQuery.data) return "";
    return (
      service?.service_name ||
      service?.name ||
      catalogQuery.data?.name ||
      (service ? `Услуга #${service.service_id}` : "")
    );
  }, [service, catalogQuery.data]);

  if (alias.resolving) {
    return (
      <div className={styles.page}>
        <div className={styles.container}>
          <IdemResolveLoading />
        </div>
      </div>
    );
  }

  if (alias.error) {
    return (
      <div className={styles.page}>
        <div className={styles.container}>
          <IdemResolveError
            message={alias.error}
            fallbackTo="/profile/payments"
            fallbackLabel="К покупкам"
          />
        </div>
      </div>
    );
  }

  if (!rawId) {
    return (
      <div className={styles.page}>
        <div className={styles.container}>
          <IdemResolveError
            message="Ссылка не указывает на платёж"
            fallbackTo="/profile/payments"
            fallbackLabel="К покупкам"
          />
        </div>
      </div>
    );
  }

  if (paymentId === null) {
    return (
      <div className={styles.page}>
        <div className={styles.container}>
          <IdemResolveError
            message="Некорректный идентификатор платежа"
            fallbackTo="/profile/payments"
            fallbackLabel="К покупкам"
          />
        </div>
      </div>
    );
  }

  if (paymentQuery.isLoading) {
    return (
      <div className={styles.page}>
        <div className={styles.container}>
          <Skeleton height={44} width={220} rounded="md" />
          <Skeleton height={220} rounded="xl" />
          <Skeleton height={170} rounded="xl" />
        </div>
      </div>
    );
  }

  if (paymentQuery.isError || !payment) {
    const isNotFound =
      paymentQuery.error instanceof ApiError && paymentQuery.error.status === 404;
    return (
      <div className={styles.page}>
        <div className={styles.container}>
          <div className={styles.stateCard} role="alert">
            <AlertTriangle size={28} className={styles.errorIcon} />
            <h2 className={styles.stateTitle}>
              {isNotFound ? "Платёж не найден" : "Не удалось загрузить платёж"}
            </h2>
            <p className={styles.stateText}>
              {isNotFound
                ? "Возможно, платёж оформлен под другим аккаунтом или ссылка устарела."
                : "Проверьте подключение и попробуйте обновить страницу."}
            </p>
            <div className={styles.stateActions}>
              <Button
                variant="gradient"
                size="md"
                onClick={() => void paymentQuery.refetch()}
              >
                Повторить
              </Button>
              <Link to="/profile/payments">
                <Button variant="secondary" size="md">
                  К покупкам
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const payHref = payment.payment_url || payment.pay_url || null;
  const converted = isConvertedPayment(payment);
  const targetLabel =
    PAYMENT_TARGET_LABEL[payment.target] || payment.target || `Счёт #${payment.id}`;
  const pageTitle =
    payment.target === "balance"
      ? "Пополнение баланса"
      : serviceTitle || `Заказ #${payment.user_svc_id ?? payment.id}`;
  const opError = operationError(operationQuery.data);
  const hasLinkedProduct = Boolean(payment.user_svc_id);
  const productUnlocked =
    hasLinkedProduct &&
    ["paid", "refunding", "refunded"].includes(String(payment.status));
  const orderStatus = service ? String(service.status) : "";
  const productBusy = orderStatus === "pending" || orderStatus === "provisioning";
  const productActive = orderStatus === "active";
  const productFailed = orderStatus === "failed";

  let heroLabel = PAYMENT_STATUS_LABEL[payment.status] || payment.status;
  let heroVariant = paymentStatusVariant(String(payment.status));
  let heroHint: React.ReactNode = null;

  if (payment.status === "pending") {
    if (!payHref) {
      heroLabel = "Создаём платёж";
      heroVariant = "warning";
      heroHint = (
        <>
          <Loader2 size={16} className={styles.spin} />
          <span>Подготавливаем ссылку на оплату...</span>
        </>
      );
    } else {
      heroLabel = "Ожидает оплаты";
      heroVariant = "warning";
      heroHint = (
        <span>
          Если вы уже оплатили, статус обновится автоматически. Ссылка на оплату
          останется доступна ниже.
        </span>
      );
    }
  } else if (payment.status === "paid") {
    if (productUnlocked) {
      if (productBusy) {
        heroLabel = "Выдаём услугу";
        heroVariant = "warning";
        heroHint = (
          <>
            <Loader2 size={16} className={styles.spin} />
            <span>Оплата получена. Создаём и настраиваем ваш товар...</span>
          </>
        );
      } else if (productActive) {
        heroLabel = "Готово";
        heroVariant = "success";
        heroHint = (
          <>
            <CheckCircle2 size={16} />
            <span>Оплата прошла успешно, товар выдан.</span>
          </>
        );
      } else if (productFailed) {
        heroLabel = "Ошибка выдачи";
        heroVariant = "danger";
        heroHint = (
          <>
            <AlertTriangle size={16} />
            <span>
              {service?.error ||
                "Не удалось выдать услугу. Средства будут возвращены автоматически."}
            </span>
          </>
        );
      }
    } else {
      heroLabel = payment.target === "balance" ? "Баланс пополнен" : "Оплачено";
      heroVariant = "success";
      heroHint = (
        <>
          <CheckCircle2 size={16} />
          <span>Платёж успешно оплачен.</span>
        </>
      );
    }
  } else if (payment.status === "review") {
    heroLabel = "На ручной проверке";
    heroVariant = "warning";
    heroHint = (
      <>
        <AlertTriangle size={16} />
        <span>
          Платёж требует ручной проверки администратором. Мы сообщим, когда статус
          изменится.
        </span>
      </>
    );
  } else if (payment.status === "failed" || payment.status === "cancelled") {
    heroHint = opError ? (
      <>
        <AlertTriangle size={16} />
        <span>{opError}</span>
      </>
    ) : (
      <span>
        {payment.status === "failed"
          ? "Не удалось провести платёж. Попробуйте оформить новый."
          : "Платёж отменён. Деньги не списаны."}
      </span>
    );
  } else if (payment.status === "refunding") {
    heroHint = <span>Оформляется возврат средств по платежу.</span>;
  } else if (payment.status === "refunded") {
    heroHint = <span>Средства возвращены.</span>;
  }

  const productValue = service
    ? extractSecretValue(service, false)
    : null;
  const productMessage =
    service?.public_data && typeof service.public_data.message === "string"
      ? service.public_data.message
      : null;
  const productChips = service ? extractOrderChips(service) : [];
  const productInstruction = service ? extractInstruction(service) : null;

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <nav className={styles.breadcrumbs} aria-label="Навигация">
          <Link to="/profile" className={styles.breadLink}>
            <ArrowLeft size={14} />
            <span>Личный кабинет</span>
          </Link>
          <span className={styles.breadSep}>/</span>
          <Link to="/profile/payments" className={styles.breadLink}>
            Покупки
          </Link>
          <span className={styles.breadSep}>/</span>
          <span className={styles.breadCurrent}>Покупка #{payment.id}</span>
        </nav>

        <section className={styles.heroCard}>
          <div className={styles.heroTop}>
            <div className={styles.heroTitleWrap}>
              <span className={styles.eyebrow}>
                <ShoppingBag size={13} />
                Покупка · Платёж #{payment.id}
              </span>
              <h1 className={styles.title}>{pageTitle}</h1>
              <div className={styles.heroMeta}>
                <span>{targetLabel}</span>
                <span>·</span>
                <span>{payment.provider}</span>
                <span>·</span>
                <span>{formatDateTime(payment.created_at)}</span>
              </div>
            </div>
            <Badge variant={heroVariant} size="md" dot={heroVariant === "success"}>
              {heroLabel}
            </Badge>
          </div>

          <div className={styles.heroBody}>
            <div className={styles.amountBlock}>
              <span className={styles.amountLabel}>
                {payment.status === "paid" || payment.status === "refunded"
                  ? "Оплачено"
                  : payment.status === "failed" || payment.status === "cancelled"
                    ? "Сумма"
                    : "К оплате"}
              </span>
              <span className={styles.amountValue}>
                {converted && payment.base_amount != null && payment.base_currency
                  ? formatCurrency(payment.base_amount, payment.base_currency)
                  : formatCurrency(payment.amount, payment.currency)}
              </span>
              {converted && (
                <span className={styles.amountOriginal}>
                  ({formatCurrency(payment.amount, payment.currency)})
                </span>
              )}
            </div>

            {payHref && payment.status === "pending" && (
              <a
                href={payHref}
                className={styles.payBtn}
                data-testid="order-pay-link"
              >
                <CreditCard size={16} />
                <span>Перейти к оплате</span>
                <ExternalLink size={14} />
              </a>
            )}
          </div>

          {heroHint && (
            <div
              className={
                heroVariant === "danger"
                  ? `${styles.hintRow} ${styles.hintDanger}`
                  : heroVariant === "success"
                    ? `${styles.hintRow} ${styles.hintSuccess}`
                    : `${styles.hintRow}`
              }
            >
              {heroHint}
            </div>
          )}
        </section>

        <div className={styles.grid}>
          <section className={styles.card}>
            <div className={styles.cardHead}>
              <h2 className={styles.cardTitle}>ДЕТАЛИ ПЛАТЕЖА</h2>
              <Link
                to={`/profile/payments?id=${payment.id}`}
                className={styles.inlineLink}
              >
                Открыть в покупках
              </Link>
            </div>
            <dl className={styles.details}>
              <div className={styles.detailRow}>
                <dt>Статус</dt>
                <dd>
                  <Badge
                    variant={paymentStatusVariant(String(payment.status))}
                    size="sm"
                  >
                    {PAYMENT_STATUS_LABEL[payment.status] || payment.status}
                  </Badge>
                </dd>
              </div>
              <div className={styles.detailRow}>
                <dt>Провайдер</dt>
                <dd>{payment.provider}</dd>
              </div>
              <div className={styles.detailRow}>
                <dt>Назначение</dt>
                <dd>{targetLabel}</dd>
              </div>
              <div className={styles.detailRow}>
                <dt>Создан</dt>
                <dd>{formatDateTime(payment.created_at)}</dd>
              </div>
              {payment.operation_id && (
                <div className={styles.detailRow}>
                  <dt>Операция</dt>
                  <dd>
                    {opError
                      ? `${payment.operation_id} · ${opError}`
                      : `#${payment.operation_id}`}
                  </dd>
                </div>
              )}
              {payment.status === "paid" && (
                <div className={styles.detailRow}>
                  <dt>Сумма</dt>
                  <dd>
                    {formatCurrency(payment.amount, payment.currency)}
                  </dd>
                </div>
              )}
            </dl>
          </section>

          {hasLinkedProduct && (
            <section className={styles.card}>
              <div className={styles.cardHead}>
                <h2 className={styles.cardTitle}>ТОВАР ПО ЗАКАЗУ</h2>
                {payment.user_svc_id && (
                  <Link
                    to={`/profile/services?id=${payment.user_svc_id}`}
                    className={styles.inlineLink}
                  >
                    Страница услуги
                  </Link>
                )}
              </div>

              {!productUnlocked ? (
                <div className={styles.lockedProduct}>
                  <div className={styles.lockedIconWrap}>
                    <Lock size={20} />
                  </div>
                  <p className={styles.lockedTitle}>Товар появится после оплаты</p>
                  <p className={styles.lockedText}>
                    Как только платёж будет подтверждён, здесь сразу начнётся выдача
                    услуги и появятся ваши данные.
                  </p>
                </div>
              ) : serviceQuery.isLoading ? (
                <div className={styles.skeletonStack}>
                  <Skeleton height={28} width={180} rounded="md" />
                  <Skeleton height={64} rounded="md" />
                </div>
              ) : serviceQuery.isError || !service ? (
                <div className={styles.blockError}>
                  <AlertTriangle size={16} />
                  <span>Не удалось загрузить связанную услугу.</span>
                </div>
              ) : (
                <div className={styles.productBody}>
                  <div className={styles.productHead}>
                    <div className={styles.productTitleWrap}>
                      <span className={styles.productName}>
                        {serviceTitle || `Услуга #${service.service_id}`}
                      </span>
                      <span className={styles.productMeta}>
                        Заказ #{service.id}
                        {service.expires_at
                          ? ` · до ${formatDate(service.expires_at)}`
                          : ""}
                      </span>
                    </div>
                    <Badge
                      variant={serviceStatusVariant(orderStatus)}
                      size="sm"
                    >
                      {SERVICE_STATUS_LABEL[orderStatus] || orderStatus}
                    </Badge>
                  </div>

                  {productBusy && (
                    <div className={`${styles.statusStrip} ${styles.statusStripWarning}`}>
                      <Loader2 size={16} className={styles.spin} />
                      <span>
                        {orderStatus === "provisioning"
                          ? "Настраиваем услугу у провайдера..."
                          : "Создаём услугу..."}
                      </span>
                    </div>
                  )}

                  {productFailed && (
                    <div className={`${styles.statusStrip} ${styles.statusStripDanger}`}>
                      <AlertTriangle size={16} />
                      <span>
                        {service.error ||
                          "Не удалось выдать услугу. Средства будут возвращены автоматически."}
                      </span>
                    </div>
                  )}

                  {productChips.length > 0 && (
                    <div className={styles.chips}>
                      {productChips.map((chip, idx) => (
                        <span key={idx} className={styles.chip}>
                          {chip}
                        </span>
                      ))}
                    </div>
                  )}

                  {productActive && productValue && (
                    <div className={styles.keyBox}>
                      <div className={styles.keyLabel}>
                        <KeyRound size={14} />
                        <span>Ваши данные</span>
                      </div>
                      <code className={styles.keyValue}>{productValue}</code>
                      <button
                        type="button"
                        className={styles.copyBtn}
                        onClick={() => copy(productValue, `order-${payment.id}`)}
                      >
                        {copiedKey === `order-${payment.id}` ? (
                          <Check size={14} />
                        ) : (
                          <Copy size={14} />
                        )}
                        <span>
                          {copiedKey === `order-${payment.id}`
                            ? "Скопировано"
                            : "Копировать"}
                        </span>
                      </button>
                    </div>
                  )}

                  {productActive && productMessage && (
                    <div className={styles.productMessage}>{productMessage}</div>
                  )}

                  {productActive && (
                    <div className={styles.productActions}>
                      <Link to={`/profile/services?id=${service.id}`}>
                        <Button variant="gradient" size="md">
                          Открыть услугу
                        </Button>
                      </Link>
                      {productInstruction && (
                        <span className={styles.hintText}>
                          Инструкция по активации доступна на странице услуги.
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {!hasLinkedProduct && payment.target === "balance" && (
            <section className={styles.card}>
              <div className={styles.cardHead}>
                <h2 className={styles.cardTitle}>ПОПОЛНЕНИЕ БАЛАНСА</h2>
              </div>
              <p className={styles.balanceNote}>
                {payment.status === "paid"
                  ? "Средства зачислены на ваш баланс. Итоговую сумму можно увидеть в шапке профиля."
                  : "После подтверждения оплаты средства автоматически поступят на баланс."}
              </p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
