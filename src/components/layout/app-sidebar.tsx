import * as React from "react"
import { useNavigate } from "react-router-dom"

import { NavDocuments } from "./nav-documents"
import { NavMain, type NavMainItem } from "./nav-main"
import { NavUser } from "./nav-user"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import {
  LayoutDashboardIcon,
  ClipboardCheckIcon,
  Building2Icon,
  AwardIcon,
  UsersIcon,
  FileTextIcon,
  HelpCircle,
  LifeBuoy,
  Settings,
  Truck,
  FileCheck2,
  ScrollText,
  AlertTriangle,
  ShieldAlert,
  ClipboardList,
  HardHat,
  ShieldCheck,
  Gift,
  Video,
  BellRing,
} from "lucide-react"
import {
  SAFETY_MODULES,
  SAFETY_DOCUMENTS,
  CURRENT_USER,
} from "@/config/navigation"
import { siteConfig } from "@/config/site"

export interface AppSidebarProps extends React.ComponentProps<typeof Sidebar> {
  onQuickCreate?: () => void
}

const moduleIconMap: Record<string, React.ReactNode> = {
  dashboard: <LayoutDashboardIcon className="size-5 shrink-0" />,
  users: <UsersIcon className="size-5 shrink-0" />,
  jobsites: <Building2Icon className="size-5 shrink-0" />,
  checklists: <ClipboardCheckIcon className="size-5 shrink-0" />,
  "toolbox-talks": <ScrollText className="size-5 shrink-0" />,
  fleet: <Truck className="size-5 shrink-0" />,
  "coi-requests": <FileCheck2 className="size-5 shrink-0" />,
    subcontractors: <HardHat className="size-5 shrink-0 text-amber-600" />,
  "coi-compliance": <ShieldCheck className="size-5 shrink-0 text-emerald-600" />,
  claims: <AlertTriangle className="size-5 shrink-0 text-destructive" />,
  "near-miss": <ShieldAlert className="size-5 shrink-0 text-amber-600" />,
  jha: <ClipboardList className="size-5 shrink-0 text-primary" />,
  workforce: <AwardIcon className="size-5 shrink-0" />,
  referrals: <Gift className="size-5 shrink-0 text-amber-600" />,
  meetings: <Video className="size-5 shrink-0 text-primary" />,
  faqs: <HelpCircle className="size-5 shrink-0" />,
  tickets: <LifeBuoy className="size-5 shrink-0" />,
  routing: <BellRing className="size-5 shrink-0 text-primary" />,
  submissions: <FileTextIcon className="size-5 shrink-0 text-primary" />,
  settings: <Settings className="size-5 shrink-0" />,
}

const documentIconMap: Record<string, React.ReactNode> = {
  "Compliance Reports": <FileTextIcon className="size-4" />,
}

export function AppSidebar({
  onQuickCreate,
  ...props
}: AppSidebarProps) {
  const navigate = useNavigate()

  const navMainItems: NavMainItem[] = React.useMemo(() => {
    return SAFETY_MODULES.map((m) => ({
      key: m.key,
      title: m.title,
      url: m.url,
      badge: m.badge,
      icon: moduleIconMap[m.key] || <LayoutDashboardIcon className="size-4" />,
    }))
  }, [])

  const navDocumentItems = React.useMemo(() => {
    return SAFETY_DOCUMENTS.map((d) => ({
      name: d.name,
      url: d.url,
      icon: documentIconMap[d.name] || <FileTextIcon className="size-4" />,
    }))
  }, [])

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              className="w-full data-[slot=sidebar-menu-button]:p-1! group-data-[collapsible=icon]:data-[slot=sidebar-menu-button]:p-0.5! cursor-pointer h-auto"
              onClick={() => navigate("/dashboard")}
            >
              <div className="flex w-full items-center group-data-[collapsible=icon]:justify-center">
                <img
                  src="/logo.jpg"
                  alt={siteConfig.name}
                  className="w-full h-auto object-contain shrink-0 rounded-md group-data-[collapsible=icon]:hidden"
                />
                <div className="hidden group-data-[collapsible=icon]:block relative size-8 shrink-0 overflow-hidden rounded-md bg-white">
                  <img
                    src="/logo.jpg"
                    alt={siteConfig.name}
                    className="h-[52px] w-auto max-w-none absolute left-[-8px] top-1/2 -translate-y-1/2"
                  />
                </div>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <NavMain
          items={navMainItems}
          onQuickCreate={onQuickCreate}
        />
        {navDocumentItems.length > 0 && (
          <NavDocuments
            items={navDocumentItems}
          />
        )}
      </SidebarContent>

      <SidebarFooter>
        <NavUser user={CURRENT_USER} />
      </SidebarFooter>
    </Sidebar>
  )
}
