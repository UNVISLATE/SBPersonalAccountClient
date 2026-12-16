import React, { useState, useMemo, useRef, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Select } from "@unvislate/sbui-sdk/components/form/Select";
import { api, ApiError } from "@/api/client";
import { getCategories, getService, getServiceBySlug } from "@/api/endpoints/catalog";
import { getProviders, createInvoice } from "@/api/endpoints/purchases";
import type { PaymentProvider, ServiceAttachment } from "@/api/types";
import { useAuth } from "@/hooks/use-auth";
import { useBranding } from "@/hooks/use-branding";
import { useClientLayout } from "@/components/layout/AppLayout";
import {
  buildIdemReturnUrl,
  newIdemKey,
  waitForPaymentUrl,
} from "@/lib/async-operations";
import { formatCurrency } from "@/lib/format";
import {
  catalogPathUrl,
  getCategoryChain,
  servicePathUrl,
} from "@/lib/catalog-paths";
import { MaskText, Reveal, Skeleton } from "@/components/motion";
import { Badge } from "@/components/ui/Badge/Badge";
import { Button } from "@/components/ui/Button/Button";
import { Input } from "@/components/ui/Input/Input";
import { MediaLightbox } from "@/components/media/MediaLightbox";
import { ProductGallery } from "@/components/catalog/ProductGallery";
import { OrderCheckoutModal } from "@/components/modals/OrderCheckoutModal";
import {
  SbuiOrderForm,
  getInitialOrderFormValues,
  validateOrderFormValues,
} from "@/components/sdui/SbuiOrderForm";
import { toast } from "sonner";
import {
  ChevronRight,
  Sparkles,
  Plus,
  CreditCard,
  Wallet,
  Tag,
  PackageX,
  Layers,
} from "lucide-react";
import clsx from "clsx";
import styles from "./ProductDetailPage.module.scss";

interface ServiceTier {
  code: string;
  label?: string;
  title?: string;
  price: number | string;
  duration_seconds?: number;
  group?: string;
  subtiers?: ServiceTier[];
}

interface ConfigurableComponentOption {
  value: string | number;
  label?: string;
  price_delta?: number | string;
}

interface ConfigurableComponent {
  code: string;
  name?: string;
  label?: string;
  type?: "select" | "slider" | "number" | string;
  default?: string | number;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  unit_price?: number | string;
  options?: ConfigurableComponentOption[];
}

interface FlatTier extends ServiceTier {
  groupTitle?: string;
}

const getErrMsg = (err: unknown, fallback: string) => {
  const raw = err instanceof ApiError ? err.detail : err instanceof Error ? err.message : fallback;
  if (raw === "promo code is invalid" || raw === "promo code not found") {
    return "Промокод недействителен или не найден";
  }
  return raw;
};

function flattenTiers(rawTiers: ServiceTier[]): FlatTier[] {
  const result: FlatTier[] = [];
  for (const item of rawTiers) {
    if (Array.isArray(item.subtiers) && item.subtiers.length > 0) {
      const groupTitle = item.title || item.label || item.code;
      for (const sub of item.subtiers) {
        result.push({ ...sub, groupTitle });
      }
    } else if (item.code) {
      result.push({ ...item, groupTitle: item.group });
    }
  }
  return result;
}

export interface ProductDetailPageProps {
  serviceSlug?: string;
  legacyId?: number;
}

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({
  serviceSlug,
  legacyId,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const { user, isAuthenticated, refreshUser } = useAuth();
  const { branding } = useBranding();
  const { openTopUp } = useClientLayout();

  const [activeMediaIndex, setActiveMediaIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const [selectedTier, setSelectedTier] = useState<string | null>(null);
  const [customAmountStr, setCustomAmountStr] = useState<string | null>(null);
  const [componentValues, setComponentValues] = useState<Record<string, string | number>>({});

  const [formOverrides, setFormOverrides] = useState<Record<string, unknown>>({});
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const [promoExpanded, setPromoExpanded] = useState(false);
  const [promocode, setPromocode] = useState("");
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [promoSuccessMsg, setPromoSuccessMsg] = useState("");
  const [checkingPromo, setCheckingPromo] = useState(false);

  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(true);
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [checkoutSubmitLabel, setCheckoutSubmitLabel] = useState("");
  const purchaseIdempotencyRef = useRef<{ payload: string; key: string } | null>(null);
  const providerIdempotencyRef = useRef<{ payload: string; key: string } | null>(null);

  const { data: service, isLoading, error } = useQuery({
    queryKey: ["catalog-service", serviceSlug ?? legacyId],
    queryFn: () =>
      serviceSlug
        ? getServiceBySlug(serviceSlug)
        : getService(Number(legacyId)),
    enabled: Boolean(serviceSlug) || typeof legacyId === "number",
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["catalog-categories"],
    queryFn: async () => {
      try {
        return await getCategories();
      } catch {
        return [];
      }
    },
    staleTime: 60_000,
  });

  const { data: providers = [] } = useQuery<PaymentProvider[]>({
    queryKey: ["payment-providers"],
    queryFn: async () => {
      try {
        return await getProviders();
      } catch {
        return [];
      }
    },
    enabled: isAuthenticated,
  });

  const categoryChain = useMemo(
    () => getCategoryChain(categories, service?.catalog_id),
    [service?.catalog_id, categories]
  );

  const canonicalPath = useMemo(() => {
    if (!service) return null;
    if (service.catalog_id && categoryChain.length === 0) return null;
    return servicePathUrl(
      { id: service.id, slug: service.slug, catalog_id: service.catalog_id },
      categories
    );
  }, [service, categoryChain.length, categories]);

  useEffect(() => {
    if (!canonicalPath) return;
    const current = location.pathname.replace(/\/+$/, "") || "/";
    if (current !== canonicalPath) {
      navigate(`${canonicalPath}${location.search}`, { replace: true });
    }
  }, [canonicalPath, location.pathname, location.search, navigate]);

  const attachments: ServiceAttachment[] = useMemo(
    () => service?.attachments || [],
    [service]
  );

  const bannerAttachment =
    attachments.find((a) => a.tag === "banner") || null;
  const bannerUrl = bannerAttachment?.url || service?.image_url || "";

  const galleryAttachments = useMemo(() => {
    return attachments.filter((a) => a.tag === "gallery");
  }, [attachments]);

  const productMedia = useMemo(() => {
    if (galleryAttachments.length > 0) return galleryAttachments;
    return bannerAttachment ? [bannerAttachment] : [];
  }, [galleryAttachments, bannerAttachment]);

  const pricingConfig = useMemo(
    () => (service?.pricing_config || {}) as Record<string, unknown>,
    [service]
  );

  const priceType = service?.price_type || "fixed";
  const currency = service?.currency || branding.currency || "RUB";

  const tiers = useMemo<FlatTier[]>(() => {
    if (priceType === "tiered" && Array.isArray(pricingConfig.tiers)) {
      return flattenTiers(pricingConfig.tiers as ServiceTier[]);
    }
    return [];
  }, [priceType, pricingConfig]);

  const activeTierCode = selectedTier || tiers[0]?.code || null;

  // 2. Custom pricing bounds
  const customMin = Number(pricingConfig.min ?? 10);
  const customMax = Number(pricingConfig.max ?? 100000);
  const customStep = Number(pricingConfig.step ?? 1);
  const effectiveCustomAmount =
    customAmountStr !== null
      ? Number(customAmountStr)
      : Number(service?.price ?? customMin);

  // 3. Configurable components
  const configComponents = useMemo<ConfigurableComponent[]>(() => {
    if (priceType === "configurable" && Array.isArray(pricingConfig.components)) {
      return pricingConfig.components as ConfigurableComponent[];
    }
    return [];
  }, [priceType, pricingConfig]);

  const effectiveComponents = useMemo(() => {
    const res: Record<string, string | number> = {};
    for (const c of configComponents) {
      if (componentValues[c.code] !== undefined) {
        res[c.code] = componentValues[c.code];
      } else if (c.default !== undefined) {
        res[c.code] = c.default;
      } else if (c.type === "switch" || c.type === "toggle") {
        res[c.code] = c.default ? 1 : 0;
      } else if (c.type === "select" && c.options?.length) {
        res[c.code] = String(c.options[0].value);
      } else {
        res[c.code] = Number(c.min ?? 0);
      }
    }
    return res;
  }, [configComponents, componentValues]);

  // 4. Merged SDUI Form state
  const formValues = useMemo(() => {
    const defaults = getInitialOrderFormValues(pricingConfig);
    return { ...defaults, ...formOverrides };
  }, [pricingConfig, formOverrides]);

  const handleFormChange = (fieldId: string, val: unknown) => {
    setFormOverrides((prev) => ({ ...prev, [fieldId]: val }));
    if (formErrors[fieldId]) {
      setFormErrors((prev) => {
        const next = { ...prev };
        delete next[fieldId];
        return next;
      });
    }
  };

  // Price calculation matching SaviorBill resolve_service_order
  const basePrice = useMemo(() => {
    if (!service) return 0;
    if (priceType === "tiered" && tiers.length > 0) {
      const active = tiers.find((t) => t.code === activeTierCode);
      return Number(active?.price ?? service.price ?? 0);
    }
    if (priceType === "custom") {
      if (!Number.isFinite(effectiveCustomAmount)) return 0;
      const markupPercent = Number(pricingConfig.markup_percent ?? 0);
      const markupFixed = Number(pricingConfig.markup_fixed ?? 0);
      let markup = 0;
      if (markupPercent > 0) markup += (effectiveCustomAmount * markupPercent) / 100;
      if (markupFixed > 0) markup += markupFixed;
      return Math.round((effectiveCustomAmount + markup) * 100) / 100;
    }
    if (priceType === "configurable") {
      let total = Number(service.price ?? 0);
      for (const comp of configComponents) {
        const val = effectiveComponents[comp.code];
        if (comp.type === "select") {
          const opt = comp.options?.find((o) => String(o.value) === String(val));
          total += Number(opt?.price_delta ?? 0);
        } else if (comp.type === "switch" || comp.type === "toggle") {
          total += val ? Number(comp.unit_price ?? 0) : 0;
        } else {
          total += Number(val ?? 0) * Number(comp.unit_price ?? 0);
        }
      }
      return total;
    }
    return Number(service.price ?? 0);
  }, [
    service,
    priceType,
    tiers,
    activeTierCode,
    effectiveCustomAmount,
    pricingConfig,
    configComponents,
    effectiveComponents,
  ]);

  const customMarkupAmount = useMemo(() => {
    if (priceType !== "custom" || !Number.isFinite(effectiveCustomAmount)) return 0;
    const markupPercent = Number(pricingConfig.markup_percent ?? 0);
    const markupFixed = Number(pricingConfig.markup_fixed ?? 0);
    let markup = 0;
    if (markupPercent > 0) markup += (effectiveCustomAmount * markupPercent) / 100;
    if (markupFixed > 0) markup += markupFixed;
    return Math.round(markup * 100) / 100;
  }, [priceType, effectiveCustomAmount, pricingConfig]);

  const finalPrice = Math.max(0, basePrice - discountAmount);

  const resetPromoIfApplied = () => {
    if (discountAmount > 0) {
      setDiscountAmount(0);
      setPromoSuccessMsg("");
      toast.info("Параметры услуги изменены. Примените промокод повторно.");
    }
  };
  const userBalance = Number(user?.balance ?? 0);
  const bonusBalance = Number(user?.bonus_balance ?? 0);
  const totalBalance = userBalance + bonusBalance;
  const canPayFromBalance = totalBalance >= finalPrice;

  const handleApplyPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promocode.trim() || !service?.id) return;

    try {
      setCheckingPromo(true);
      const res = await api.get<{
        valid: boolean;
        discount: number;
        final_price: number;
        reason?: string;
      }>(
        `/promocodes/${encodeURIComponent(promocode.trim().toUpperCase())}/quote?service_id=${service.id}`
      );

      if (res.valid && res.discount > 0) {
        setDiscountAmount(Number(res.discount));
        const formattedDiscount = formatCurrency(res.discount, currency);
        setPromoSuccessMsg(`Скидка ${formattedDiscount} применена!`);
        toast.success(`Промокод применен: -${formattedDiscount}`);
      } else {
        setDiscountAmount(0);
        setPromoSuccessMsg("");
        toast.error(res.reason || "Промокод не дает скидку на этот товар");
      }
    } catch (err) {
      setDiscountAmount(0);
      setPromoSuccessMsg("");
      toast.error(getErrMsg(err, "Неверный или недействительный промокод"));
    } finally {
      setCheckingPromo(false);
    }
  };

  const validateCheckoutReady = (): boolean => {
    if (!isAuthenticated) {
      toast.info("Войдите в аккаунт для оформления заказа");
      const from = encodeURIComponent(location.pathname + location.search);
      navigate(`/login?from=${from}`);
      return false;
    }

    if (!acceptedTerms) {
      toast.error("Необходимо принять условия соглашения");
      return false;
    }

    if (!service) return false;

    if (priceType === "custom") {
      if (
        !Number.isFinite(effectiveCustomAmount) ||
        effectiveCustomAmount < customMin ||
        effectiveCustomAmount > customMax
      ) {
        toast.error(`Введите сумму от ${customMin} до ${customMax} ${currency}`);
        return false;
      }
      if (customStep > 0) {
        const diff = Math.abs(effectiveCustomAmount - customMin);
        const remainder = diff % customStep;
        if (remainder > 1e-6 && Math.abs(remainder - customStep) > 1e-6) {
          toast.error(`Сумма должна быть кратна шагу ${customStep}`);
          return false;
        }
      }
    }

    const validationErrs = validateOrderFormValues(pricingConfig, formValues);
    if (Object.keys(validationErrs).length > 0) {
      setFormErrors(validationErrs);
      toast.error(Object.values(validationErrs)[0]);
      return false;
    }

    return true;
  };

  const handleOpenCheckout = () => {
    if (!validateCheckoutReady()) return;
    setCheckoutOpen(true);
  };

  const executePurchase = async (selectedMethod: string, paymentCurrency?: string) => {
    if (!validateCheckoutReady() || !service) return;

    const orderPayload = {
      service_id: service.id,
      tier_code: priceType === "tiered" ? activeTierCode || undefined : undefined,
      custom_amount: priceType === "custom" ? effectiveCustomAmount : undefined,
      components: priceType === "configurable" ? effectiveComponents : undefined,
      form: Object.keys(formValues).length > 0 ? formValues : undefined,
      promocode: discountAmount > 0 ? promocode.trim().toUpperCase() : undefined,
    };

    const payloadKey = JSON.stringify(orderPayload);
    try {
      setIsPurchasing(true);

      if (selectedMethod === "balance") {
        if (!canPayFromBalance) {
          toast.error("Недостаточно средств на балансе. Пополните счёт или выберите прямую оплату.");
          setCheckoutOpen(false);
          openTopUp();
          return;
        }

        setCheckoutSubmitLabel("Оформляем заказ…");
        if (
          !purchaseIdempotencyRef.current ||
          purchaseIdempotencyRef.current.payload !== payloadKey
        ) {
          purchaseIdempotencyRef.current = { payload: payloadKey, key: newIdemKey() };
        }
        const res = await api.post<{
          id: number;
          service_id: number;
          status: string;
          operation_id?: number | null;
          public_data?: Record<string, unknown>;
        }>("/user/services/create", orderPayload, {
          headers: { "Idempotency-Key": purchaseIdempotencyRef.current.key },
        });
        purchaseIdempotencyRef.current = null;

        toast.success("Заказ оформлен, открываем страницу услуги");
        setCheckoutOpen(false);
        await refreshUser();
        await qc.invalidateQueries({ queryKey: ["user-services"] });
        await qc.invalidateQueries({ queryKey: ["user-purchases"] });
        navigate(`/profile/services?id=${res.id}`);
      } else {
        // Note: For target="service", backend resolves authoritative price server-side (must NOT send amount)
        setCheckoutSubmitLabel("Создаём платёж…");
        const signature = `service-provider:${service.id}:${selectedMethod}:${paymentCurrency || currency}:${payloadKey}`;
        if (
          !providerIdempotencyRef.current ||
          providerIdempotencyRef.current.payload !== signature
        ) {
          providerIdempotencyRef.current = { payload: signature, key: newIdemKey() };
        }
        const idemKey = providerIdempotencyRef.current.key;
        const payment = await createInvoice(
          {
            target: "service",
            provider: selectedMethod,
            currency: paymentCurrency || currency,
            return_url: buildIdemReturnUrl("/profile/order", idemKey),
            ...orderPayload,
          },
          { idempotencyKey: idemKey }
        );
        providerIdempotencyRef.current = null;
        setCheckoutSubmitLabel("Подготавливаем ссылку на оплату…");
        const ready = await waitForPaymentUrl(payment.id, payment);
        const redirectUrl = ready.payment_url || ready.pay_url;
        if (redirectUrl && /^https?:\/\//i.test(redirectUrl)) {
          setCheckoutOpen(false);
          toast.success("Переход на страницу оплаты...");
          window.location.href = redirectUrl;
        } else {
          toast.error("Некорректная ссылка на оплату");
        }
      }
    } catch (err) {
      if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
        if (selectedMethod === "balance") {
          purchaseIdempotencyRef.current = null;
        } else {
          providerIdempotencyRef.current = null;
        }
      }
      toast.error(getErrMsg(err, "Ошибка при оплате заказа"));
    } finally {
      setIsPurchasing(false);
      setCheckoutSubmitLabel("");
    }
  };

  if (isLoading) {
    return (
      <div className={styles.page}>
        <div className={styles.container}>
          <Skeleton height={24} width={220} rounded="sm" />
          <div className={styles.layoutGrid}>
            <div className={styles.leftCol}>
              <Skeleton height={260} rounded="xl" />
              <Skeleton height={160} rounded="xl" />
            </div>
            <div className={styles.rightCol}>
              <Skeleton height={380} rounded="xl" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error || !service) {
    return (
      <div className={styles.page}>
        <div className={styles.container}>
          <Reveal variant="fade-up" eager className={styles.emptyState}>
            <div className={styles.emptyIconWrap}>
              <PackageX size={28} />
            </div>
            <h2 className={styles.emptyTitle}>Товар не найден</h2>
            <p className={styles.emptySubtitle}>
              Возможно, товар снят с продажи или ссылка устарела.
            </p>
            <Button variant="gradient" size="md" onClick={() => navigate("/catalog")}>
              Вернуться в каталог
            </Button>
          </Reveal>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <nav className={styles.breadcrumbs} aria-label="Хлебные крошки">
          <Link to="/catalog" className={styles.breadLink}>
            Каталог
          </Link>
          {categoryChain.map((cat, idx) => {
            const slugPath = categoryChain.slice(0, idx + 1).map((c) => c.slug);
            return (
              <React.Fragment key={cat.id}>
                <ChevronRight size={13} className={styles.breadDivider} />
                <Link to={catalogPathUrl(slugPath)} className={styles.breadLink}>
                  {cat.name}
                </Link>
              </React.Fragment>
            );
          })}
          <ChevronRight size={13} className={styles.breadDivider} />
          <span className={styles.breadCurrent}>{service.name}</span>
        </nav>

        {productMedia.length > 0 && (
          <Reveal variant="fade-up" delay={40} eager>
            <ProductGallery
              items={productMedia}
              activeIndex={activeMediaIndex}
              onIndexChange={setActiveMediaIndex}
              onOpenLightbox={(idx) => {
                setActiveMediaIndex(idx);
                setLightboxOpen(true);
              }}
            />
          </Reveal>
        )}

        <div className={styles.layoutGrid}>
          {/* Left Column */}
          <div className={styles.leftCol}>
            <Reveal variant="fade-up" eager>
              <div className={styles.heroCard}>
                <div className={styles.heroContent}>
                  {categoryChain.length > 0 && (
                    <span className={styles.categoryText}>
                      <Layers size={13} />
                      <span>
                        {categoryChain.map((cat) => cat.name).join(" / ")}
                      </span>
                    </span>
                  )}

                  <h1 className={styles.productTitle}>
                    <MaskText direction="up" duration={600}>
                      {service.name}
                    </MaskText>
                  </h1>

                  <div className={styles.badgesRow}>
                    {service.out_of_stock ? (
                      <Badge variant="muted" size="md" dot>
                        Нет в наличии
                      </Badge>
                    ) : (
                      <Badge variant="success" size="md" dot>
                        В наличии
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
            </Reveal>
          </div>

          {/* Right Column: Checkout Sidebar */}
          <Reveal variant="fade-up" delay={80} eager className={styles.rightCol}>
            <div className={styles.balancePillWidget}>
              <div className={styles.balanceLeft}>
                <div className={styles.balanceIconWrap}>
                  <Wallet size={16} />
                </div>
                <div className={styles.balanceTextWrap}>
                  <span className={styles.balancePillLabel}>Ваш баланс</span>
                  <span className={styles.balancePillVal}>
                    {formatCurrency(userBalance, currency)}
                    {bonusBalance > 0 && (
                      <span className={styles.bonusPillVal}>
                        {" "}
                        +{bonusBalance.toFixed(0)} бон.
                      </span>
                    )}
                  </span>
                </div>
              </div>
              <button type="button" className={styles.pillTopUpBtn} onClick={openTopUp}>
                <Plus size={13} />
                <span>Пополнить</span>
              </button>
            </div>

            <div className={styles.checkoutBox}>
              <h2 className={styles.checkoutTitle}>ОФОРМЛЕНИЕ ЗАКАЗА</h2>

              {/* Pricing Mode 1: Tiered Plans */}
              {priceType === "tiered" && tiers.length > 0 && (
                <div className={styles.tiersSection}>
                  {tiers.map((t) => {
                    const isSelected = activeTierCode === t.code;
                    return (
                      <button
                        key={t.code}
                        type="button"
                        className={clsx(styles.tierCard, isSelected && styles.tierSelected)}
                        onClick={() => {
                          setSelectedTier(t.code);
                          resetPromoIfApplied();
                        }}
                      >
                        <div className={styles.tierLeft}>
                          <span className={styles.radioDot}>
                            {isSelected && <span className={styles.innerDot} />}
                          </span>
                          <div className={styles.tierMeta}>
                            <span className={styles.tierLabel}>
                              {t.title || t.label || t.code}
                            </span>
                            {t.groupTitle && (
                              <span className={styles.tierGroup}>{t.groupTitle}</span>
                            )}
                          </div>
                        </div>
                        <span className={styles.tierPrice}>
                          {formatCurrency(t.price, currency)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Pricing Mode 2: Custom Amount */}
              {priceType === "custom" && (
                <div className={styles.customPriceBlock}>
                  <Input
                    label="Сумма зачисления"
                    type="number"
                    min={customMin}
                    max={customMax}
                    step={customStep}
                    value={customAmountStr ?? String(effectiveCustomAmount)}
                    onChange={(e) => {
                      setCustomAmountStr(e.target.value);
                      resetPromoIfApplied();
                    }}
                    hint={`Допустимо от ${formatCurrency(customMin, currency)} до ${formatCurrency(customMax, currency)}`}
                    rightSlot={<span className={styles.currencyTag}>{currency}</span>}
                  />
                  {customMarkupAmount > 0 && (
                    <div
                      style={{
                        marginTop: 8,
                        padding: "10px 12px",
                        borderRadius: 8,
                        background: "var(--color-surface, rgba(255,255,255,0.04))",
                        fontSize: 12,
                        display: "flex",
                        flexDirection: "column",
                        gap: 4,
                        color: "var(--color-text-muted)",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span>Сумма к зачислению:</span>
                        <span style={{ color: "var(--color-text)" }}>
                          {formatCurrency(effectiveCustomAmount, currency)}
                        </span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span>Комиссия сервиса:</span>
                        <span style={{ color: "var(--color-text)" }}>
                          +{formatCurrency(customMarkupAmount, currency)}
                        </span>
                      </div>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          fontWeight: 600,
                          borderTop: "1px solid rgba(255,255,255,0.08)",
                          paddingTop: 4,
                          marginTop: 2,
                        }}
                      >
                        <span>Итого к оплате:</span>
                        <span style={{ color: "var(--color-accent, #009080)" }}>
                          {formatCurrency(basePrice, currency)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Pricing Mode 3: Configurable Components */}
              {priceType === "configurable" && configComponents.length > 0 && (
                <div className={clsx(styles.configSection, "sbui-form-scope")}>
                  {configComponents.map((comp) => {
                    const val = effectiveComponents[comp.code];

                    if (comp.type === "select" && comp.options) {
                      const opts = comp.options.map((o) => {
                        const delta = Number(o.price_delta ?? 0);
                        return {
                          value: String(o.value),
                          label:
                            (o.label || String(o.value)) +
                            (delta !== 0
                              ? ` (${delta > 0 ? "+" : ""}${formatCurrency(delta, currency)})`
                              : ""),
                        };
                      });
                      return (
                        <Select
                          key={comp.code}
                          label={comp.name || comp.label || comp.code}
                          options={opts}
                          value={String(val)}
                          onChange={(next) => {
                            setComponentValues((prev) => ({ ...prev, [comp.code]: next }));
                            resetPromoIfApplied();
                          }}
                        />
                      );
                    }

                    if (comp.type === "switch" || comp.type === "toggle") {
                      const isChecked = Boolean(Number(val));
                      const unitPrice = Number(comp.unit_price ?? 0);
                      return (
                        <div
                          key={comp.code}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            padding: "12px 14px",
                            background: "rgba(255, 255, 255, 0.03)",
                            border: "1px solid rgba(255, 255, 255, 0.08)",
                            borderRadius: "10px",
                          }}
                        >
                          <div>
                            <div style={{ fontSize: "13px", fontWeight: 500, color: "var(--color-text)" }}>
                              {comp.name || comp.label || comp.code}
                            </div>
                            {unitPrice > 0 && (
                              <div style={{ fontSize: "11px", color: "var(--color-text-secondary)", marginTop: "2px" }}>
                                +{formatCurrency(unitPrice, currency)}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={isChecked}
                            onClick={() => {
                              setComponentValues((prev) => ({ ...prev, [comp.code]: isChecked ? 0 : 1 }));
                              resetPromoIfApplied();
                            }}
                            style={{
                              width: "40px",
                              height: "22px",
                              borderRadius: "9999px",
                              background: isChecked ? "var(--color-accent)" : "rgba(255, 255, 255, 0.16)",
                              border: "none",
                              position: "relative",
                              cursor: "pointer",
                              transition: "background 0.2s ease",
                              flexShrink: 0,
                            }}
                          >
                            <div
                              style={{
                                width: "16px",
                                height: "16px",
                                borderRadius: "50%",
                                background: "#ffffff",
                                position: "absolute",
                                top: "3px",
                                left: isChecked ? "21px" : "3px",
                                transition: "left 0.2s ease",
                              }}
                            />
                          </button>
                        </div>
                      );
                    }

                    const min = Number(comp.min ?? 0);
                    const max = Number(comp.max ?? 100);
                    const step = Number(comp.step ?? 1);
                    const numVal = Number(val ?? min);
                    const unitPrice = Number(comp.unit_price ?? 0);

                    return (
                      <div key={comp.code} className={styles.sliderComp}>
                        <div className={styles.sliderTop}>
                          <span className={styles.sliderLabel}>
                            {comp.name || comp.label || comp.code}
                          </span>
                          <span className={styles.sliderVal}>
                            {numVal} {comp.unit || ""}
                            {unitPrice > 0 && (
                              <span className={styles.sliderDelta}>
                                {" "}
                                (+{formatCurrency(numVal * unitPrice, currency)})
                              </span>
                            )}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={min}
                          max={max}
                          step={step}
                          value={numVal}
                          onChange={(e) => {
                            setComponentValues((prev) => ({
                              ...prev,
                              [comp.code]: Number(e.target.value),
                            }));
                            resetPromoIfApplied();
                          }}
                          className={styles.rangeInput}
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              {priceType === "fixed" && (
                <div className={clsx(styles.tierCard, styles.tierSelected, styles.tierStatic)}>
                  <div className={styles.tierLeft}>
                    <span className={styles.radioDot}>
                      <span className={styles.innerDot} />
                    </span>
                    <span className={styles.tierLabel}>Лицензия / Доступ</span>
                  </div>
                  <span className={styles.tierPrice}>
                    {formatCurrency(service.price, currency)}
                  </span>
                </div>
              )}

              <SbuiOrderForm
                pricingConfig={pricingConfig}
                values={formValues}
                onChange={handleFormChange}
                errors={formErrors}
              />

              {service.allow_promotions === false ? (
                <div
                  className={styles.promoContainer}
                  style={{
                    padding: "10px 14px",
                    fontSize: 12,
                    color: "var(--color-text-muted)",
                    border: "1px dashed var(--color-border, rgba(255,255,255,0.1))",
                    borderRadius: 8,
                    textAlign: "center",
                  }}
                >
                  Товар не участвует в акциях и скидках
                </div>
              ) : (
                <div className={styles.promoContainer}>
                  {!promoExpanded ? (
                    <div className={styles.promoTriggerRow}>
                      <div className={styles.promoTextWrap}>
                        <Tag size={14} className={styles.promoTagIcon} />
                        <span>Есть промокод?</span>
                      </div>
                      <button
                        type="button"
                        className={styles.promoLinkBtn}
                        onClick={() => setPromoExpanded(true)}
                      >
                        Ввести
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleApplyPromo} className={styles.promoForm}>
                      <div className={styles.promoInputRow}>
                        <Input
                          type="text"
                          value={promocode}
                          onChange={(e) => setPromocode(e.target.value)}
                          placeholder="Промокод..."
                          autoFocus
                        />
                        <Button
                          type="submit"
                          variant="secondary"
                          size="md"
                          loading={checkingPromo}
                          disabled={!promocode.trim()}
                        >
                          Применить
                        </Button>
                      </div>
                      {promoSuccessMsg && (
                        <span className={styles.promoSuccessText}>{promoSuccessMsg}</span>
                      )}
                    </form>
                  )}
                </div>
              )}

              <label className={styles.termsLabel}>
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className={styles.checkbox}
                />
                <span className={styles.termsText}>
                  Принимаю пользовательское соглашение и условия покупки
                </span>
              </label>

              <Button
                variant="gradient"
                size="lg"
                loading={isPurchasing}
                onClick={handleOpenCheckout}
                disabled={service.out_of_stock || !acceptedTerms}
                className={styles.checkoutBtn}
                icon={<CreditCard size={18} />}
              >
                {service.out_of_stock
                  ? "Нет в наличии"
                  : `Оплатить ${formatCurrency(finalPrice, currency)}`}
              </Button>
            </div>
          </Reveal>
        </div>

        {service.description && (
          <Reveal variant="fade-up" delay={100} eager className={styles.descriptionSection}>
            <div className={styles.descHeader}>
              <Sparkles size={17} className={styles.descIcon} />
              <h2 className={styles.descTitle}>ОПИСАНИЕ ПРОДУКТА</h2>
            </div>
            <div className={styles.descBody}>
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {service.description}
              </ReactMarkdown>
            </div>
          </Reveal>
        )}
      </div>

      <OrderCheckoutModal
        isOpen={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        serviceName={service.name}
        serviceSubtitle={
          priceType === "tiered"
            ? tiers.find((t) => t.code === activeTierCode)?.title ||
              tiers.find((t) => t.code === activeTierCode)?.label
            : priceType === "configurable"
              ? `${Object.values(effectiveComponents).slice(0, 3).join(" · ")}`
              : undefined
        }
        thumbnailUrl={bannerUrl || service.image_url}
        currency={currency}
        basePrice={basePrice}
        promoCode={promocode.trim() || undefined}
        promoDiscount={discountAmount}
        userBalance={userBalance}
        bonusBalance={bonusBalance}
        providers={providers}
        isSubmitting={isPurchasing}
        submittingText={checkoutSubmitLabel}
        onOpenTopUp={openTopUp}
        onConfirm={executePurchase}
        allowBonus={service.allow_promotions !== false}
        fullBonusOnly={service.full_bonus_only === true}
      />

      <MediaLightbox
        isOpen={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
        items={productMedia.map((a) => ({
          id: a.id,
          url: a.url,
          type: (a.kind === "video" ? "video" : "image") as "image" | "video",
          poster:
            a.thumb?.url ||
            (a.kind === "video" ? `/api/media/${a.token}.thumb` : undefined),
          previews: a.previews?.map((p) => p.url),
        }))}
        currentIndex={activeMediaIndex}
        onNavigate={(idx) => setActiveMediaIndex(idx)}
      />
    </div>
  );
};
