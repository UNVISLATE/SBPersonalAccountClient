import React from "react";
import { Link } from "react-router-dom";
import { CapsuleTabs, MaskText } from "@/components/motion";
import { Button } from "@/components/ui/Button/Button";
import { ChevronRight, Plus, Tag, User, Key, Receipt, Users } from "lucide-react";
import styles from "./ProfileHeader.module.scss";

export type ProfileTabId = "profile" | "services" | "purchases" | "referral";

export interface ProfileHeaderProps {
  login: string;
  activeTab: ProfileTabId;
  onTabChange: (tab: ProfileTabId) => void;
  servicesCount: number;
  purchasesCount: number;
  referralsCount?: number;
  onOpenTopUp: () => void;
  onOpenPromo: () => void;
}

export const ProfileHeader: React.FC<ProfileHeaderProps> = ({
  login,
  activeTab,
  onTabChange,
  servicesCount,
  purchasesCount,
  referralsCount,
  onOpenTopUp,
  onOpenPromo,
}) => {
  const tabs = [
    { id: "profile", label: "Мой профиль", icon: <User size={15} /> },
    {
      id: "services",
      label: "Услуги и ключи",
      icon: <Key size={15} />,
      badge: servicesCount > 0 ? servicesCount : undefined,
    },
    {
      id: "purchases",
      label: "Платежи",
      icon: <Receipt size={15} />,
      badge: purchasesCount > 0 ? purchasesCount : undefined,
    },
    {
      id: "referral",
      label: "Рефералы",
      icon: <Users size={15} />,
      badge: referralsCount && referralsCount > 0 ? referralsCount : undefined,
    },
  ];
  const activeTabLabel = tabs.find((tab) => tab.id === activeTab)?.label;

  return (
    <div className={styles.header}>
      <div className={styles.topRow}>
        <div className={styles.titleBlock}>
          <nav className={styles.breadcrumbs} aria-label="Хлебные крошки">
            <Link to="/catalog" className={styles.breadLink}>
              Главная
            </Link>
            <ChevronRight size={13} className={styles.breadDivider} />
            {activeTab === "profile" ? (
              <span className={styles.breadCurrent}>Личный кабинет</span>
            ) : (
              <>
                <Link to="/profile" className={styles.breadLink}>
                  Личный кабинет
                </Link>
                {activeTabLabel && (
                  <>
                    <ChevronRight size={13} className={styles.breadDivider} />
                    <span className={styles.breadCurrent}>{activeTabLabel}</span>
                  </>
                )}
              </>
            )}
          </nav>
          <h1 className={styles.title}>
            <MaskText direction="up" duration={600}>
              Добро пожаловать, @{login}!
            </MaskText>
          </h1>
        </div>

        <div className={styles.actions}>
          <Button
            variant="outline"
            size="md"
            icon={<Tag size={15} />}
            onClick={onOpenPromo}
          >
            Промокод
          </Button>
          <Button
            variant="gradient"
            size="md"
            icon={<Plus size={16} />}
            onClick={onOpenTopUp}
          >
            Пополнить баланс
          </Button>
        </div>
      </div>

      <CapsuleTabs
        items={tabs}
        activeId={activeTab}
        onChange={(id) => onTabChange(id as ProfileTabId)}
        layoutId="profile-tabs-pill"
      />
    </div>
  );
};
