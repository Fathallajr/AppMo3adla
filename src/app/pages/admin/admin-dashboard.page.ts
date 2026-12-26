import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import * as ExcelJS from 'exceljs';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize, firstValueFrom, timeout } from 'rxjs';
import { CmsPageKey, cmsPageDefaults, cmsPageOptions } from '../../core/cms-page.registry';
import { displayProgramLabel } from '../../core/program-labels';
import { AdminAuthService } from '../../core/services/admin-auth.service';
import { MonthlyContentService } from '../../core/services/monthly-content.service';
import { AdminApiService, AdminUser, Customer, DashboardSummary, Feedback, FreeCodeCampaign, FreeCodeInventoryStat, FreeCodeRequest, FreeCodeStatus, Lead, Program, SubscriptionAmountSummary, SubscriptionCampaign, SubscriptionRequest, SubscriptionRenewalAnalysis, SubscriptionRenewalRow, WheelClaim } from '../../core/services/admin-api.service';
import { SeoService } from '../../core/seo.service';
import { ContactFormComponent } from './forms/contact-form.component';
import { FaqFormComponent } from './forms/faq-form.component';
import { HomeFormComponent } from './forms/home-form.component';
import { NewsFormComponent, NewsItem } from './forms/news-form.component';
import { SubDetailsFormComponent } from './forms/sub-details-form.component';
import { SubAbReviewsFormComponent } from './forms/sub-ab-reviews-form.component';
import { JsonContentFormComponent } from './forms/json-content-form.component';
import { SuccessStoriesFormComponent } from './forms/success-stories-form.component';
import { Batch2027FormComponent } from './forms/batch-2027-form.component';
import { LaunchOfferFormComponent } from './forms/launch-offer-form.component';
import { RequirementsFormComponent } from './forms/requirements-form.component';
import { SchoolsFormComponent } from './forms/schools-form.component';
import { ProgramLabelPipe } from '../../shared/pipes/program-label.pipe';
import { DEFAULT_SCHOOLS } from '../../core/schools.defaults';
import { EmployeesFormComponent } from './forms/employees-form.component';
import { FinanceFormComponent } from './forms/finance-form.component';
import { StudioFinanceFormComponent } from './forms/studio-finance-form.component';
import { SiteAnalysisPageComponent } from './site-analysis.page';

interface PageOption {
	key: CmsPageKey;
	route: string;
	title: string;
	description: string;
	group: string;
}

type AdminDataView = 'overview' | 'leads' | 'customers' | 'feedback' | 'programs' | 'wheel' | 'free-codes' | 'subscription-requests' | 'subscription-codes' | 'subscription-renewal-analysis' | 'admins' | 'analytics' | 'finance' | 'finance-payroll' | 'finance-studio' | 'finance-application';
type PaginationItem = number | '…';
interface FreeCodeCalendarDay { iso: string; label: number; inMonth: boolean; }
interface SubscriptionRequestEditDraft {
	program: string;
	name: string;
	whatsapp: string;
	telegram: string;
	supervisor: string;
	groupType: string;
	paymentRecipient: string;
	transferFrom: string;
	transferAt: string;
	school: string;
}

@Component({
	selector: 'app-admin-dashboard-page',
	standalone: true,
	imports: [
		CommonModule,
		FormsModule,
		ContactFormComponent,
		FaqFormComponent,
		HomeFormComponent,
		NewsFormComponent,
		SubDetailsFormComponent,
		SubAbReviewsFormComponent,
		JsonContentFormComponent,
		SuccessStoriesFormComponent,
		Batch2027FormComponent,
		LaunchOfferFormComponent,
		RequirementsFormComponent,
		SchoolsFormComponent,
		ProgramLabelPipe,
		EmployeesFormComponent,
		FinanceFormComponent,
		StudioFinanceFormComponent,
		SiteAnalysisPageComponent
	],
	templateUrl: './admin-dashboard.page.html',
	styleUrls: ['./admin-dashboard.page.css']
})
export class AdminDashboardPageComponent implements OnInit, OnDestroy {
	private feedbackRefreshTimer: ReturnType<typeof setInterval> | null = null;
	private readonly sidebarStateStorageKey = 'admin-sidebar-state-v1';
	sidebarOpen = false;
	sidebarCollapsed = false;
	financeMenuOpen = false;
	subscriptionMenuOpen = false;
	engagementMenuOpen = false;
	activeView: 'overview' | 'leads' | 'customers' | 'feedback' | 'programs' | 'wheel' | 'free-codes' | 'subscription-requests' | 'subscription-codes' | 'subscription-renewal-analysis' | 'admins' | 'analytics' | 'finance' | 'finance-payroll' | 'finance-studio' | 'finance-application' | 'cms' = 'leads';
	private trackedAdminView = '';
	dashboard: DashboardSummary | null = {
		totalLeads: 0,
		todayLeads: 0,
		wheelClaimsCount: 0,
		byStatus: {},
		byProgram: {},
		recentLeads: [],
		recentActivity: []
	};
	leads: Lead[] = [];
	customers: Customer[] = [];
	customersPage = 1; customersPages = 1; customerPageNumbers: PaginationItem[] = [1]; customersTotal = 0; customerSearch = ''; customerStatus = ''; isLoadingCustomers = false; customersLoaded = false;
	customersInterestedCount = 0;
	readonly customerStatuses = ['new', 'batch_28', 'contacted', 'no_response', 'interested', 'registered', 'free_code', 'not_interested', 'follow_up', 'closed'];
	readonly customerSlaHours = 24;
	customerPendingDeletion: Customer | null = null; customerPendingView: Customer | null = null; customerPendingNote: Customer | null = null; customerPendingReadNote: Customer | null = null; customerPendingEdit: Customer | null = null; customerEditName = ''; customerEditPhone = ''; customerNoteDraft = ''; isSavingCustomerNote = false; isSavingCustomerEdit = false;
	openCustomerActionMenuId: string | null = null;
	get openCustomerAction(): Customer | null { return this.customers.find(customer => customer.id === this.openCustomerActionMenuId) || null; }
	customerImportPreview: { importId: string; added: number; duplicate: number; invalid: number; total: number } | null = null;
	customerImportInstructionsOpen = false;
	programs: Program[] = [];
	wheelClaims: WheelClaim[] = [];
	freeCodeRequests: FreeCodeRequest[] = [];
	freeCodePage = 1; freeCodePages = 1; freeCodePageNumbers: PaginationItem[] = [1]; freeCodeTotal = 0;
	freeCodeSearch = ''; freeCodeProgramFilter = ''; freeCodeDateFrom = ''; freeCodeDateTo = '';
	freeCodeDateRangeOpen = false;
	freeCodeCalendarMonth = new Date();
	readonly freeCodePrograms = ['معادلة هندسة عربي', 'معادلة حاسبات عربي', 'معادلة هندسة لغات', 'معادلة حاسبات لغات'];
	freeCodeStatus: FreeCodeStatus = { enabled: true, open: true, endsAt: '', limit: 0, claimedCount: 0, remaining: null };
	freeCodeSettingsDraft = { enabled: true, endsAt: '', limit: 0 };
	freeCodeCampaigns: FreeCodeCampaign[] = [];
	freeCodeCampaignFilter = '';
	freeCodeCampaignDraft: { name: string; endsAt: string; limit: number; enabled: boolean; deliveryMethod: 'automatic' | 'whatsapp'; file: File | null } = { name: '', endsAt: '', limit: 0, enabled: true, deliveryMethod: 'whatsapp', file: null };
	freeCodeUploadFile: File | null = null;
	freeCodeUploadCampaignId = '';
	freeCodeCampaignModalOpen = false;
	freeCodeBranchFiles: Record<string, File | null> = {};
	freeCodeBranchCounts: Record<string, number> = {};
	freeCodeInventory: Array<{ id: string; program: string; code: string; expiresAt?: string; status: string; studentName?: string; whatsapp?: string; usedAt?: string; requestedAt?: string }> = [];
	freeCodeInventoryStats: FreeCodeInventoryStat[] = [];
	freeCodeInventoryCampaignId = '';
	freeCodeDetailCampaign: FreeCodeCampaign | null = null;
	freeCodeDetailInventory: Array<{ id: string; program: string; code: string; expiresAt?: string; status: string; studentName?: string; whatsapp?: string; usedAt?: string; requestedAt?: string }> = [];
	freeCodeDetailStats: FreeCodeInventoryStat[] = [];
	subscriptionRequests: SubscriptionRequest[] = [];
	subscriptionCampaigns: SubscriptionCampaign[] = [];
	subscriptionCampaignPage = 1;
	subscriptionCampaignPageSize = 6;
	subscriptionCampaign: SubscriptionCampaign | null = null;
	subscriptionCampaignDetailId = '';
	subscriptionCampaignUpdatingId = '';
	subscriptionInventoryStats: Array<{ program: string; total: number; available: number; used: number; cancelled: number }> = [];
	subscriptionInventoryAmountSummary: SubscriptionAmountSummary[] = [];
	subscriptionInventory: Array<{ id: string; program: string; code: string; status: string; requestId?: string; referenceCode?: string; studentName?: string; studentWhatsapp?: string; parentWhatsapp?: string; studentTelegram?: string; supervisor?: string; groupType?: string; paymentRecipient?: string; transferFrom?: string; transferAt?: string; school?: string; adminNote?: string; requestCreatedAt?: string; requestUpdatedAt?: string; usedAt?: string; createdAt?: string }> = [];
	subscriptionInventorySearch = '';
	subscriptionInventoryStatus = '';
	subscriptionInventoryProgram = '';
	subscriptionInventoryGroupType = '';
	subscriptionInventoryPage = 1;
	subscriptionInventoryPageSize = 10;
	subscriptionFiles: Record<string, File> = {};
	subscriptionCodeCounts: Record<string, number> = {};
	subscriptionFileValidation: Record<string, string> = {};
	subscriptionCampaignDraft = { name: '', monthLabel: '' };
	subscriptionCampaignModalOpen = false;
	subscriptionCampaignModalSubmitted = false;
	subscriptionSearch = ''; subscriptionStatus = ''; subscriptionProgram = ''; subscriptionSupervisor = ''; subscriptionCampaignFilter = ''; subscriptionGroupType = '';
	subscriptionRenewalAnalysis: SubscriptionRenewalAnalysis | null = null; subscriptionRenewalPreviousCampaigns: string[] = []; subscriptionRenewalCurrentCampaign = ''; subscriptionRenewalProgram = ''; subscriptionRenewalStatusFilter: 'all' | 'not_renewed' | 'renewed_confirmed' | 'renewed_likely' = 'not_renewed'; selectedSubscriptionRenewalRow: SubscriptionRenewalRow | null = null; isSubscriptionRenewalStudentModalOpen = false; subscriptionRenewalEditStatus: SubscriptionRenewalRow['renewalStatus'] = 'not_renewed'; subscriptionRenewalEditScore = 0; isSavingSubscriptionRenewalOverride = false; isLoadingSubscriptionRenewalAnalysis = false; isSubscriptionRenewalCampaignDropdownOpen = false;
	subscriptionRenewalPage = 1; readonly subscriptionRenewalPageSize = 20;
	readonly subscriptionSupervisors = ['مهندسة حبيبة', 'مهندسة هدير', 'مهندسة ندى', 'مهندسة مي', 'مهندسة إيمان', 'مهندسة أشرقت', 'طالب جديد'];
		get subscriptionSupervisorOptions(): string[] {
			const isLanguages = this.subscriptionProgram === 'معادلة هندسة لغات' || this.subscriptionProgram === 'معادلة حاسبات لغات';
			return isLanguages ? ['مهندسة هدير', 'طالب جديد'] : this.subscriptionSupervisors;
		}
		get subscriptionEditSupervisorOptions(): string[] {
			const isLanguages = this.subscriptionEditDraft.program === 'معادلة هندسة لغات' || this.subscriptionEditDraft.program === 'معادلة حاسبات لغات';
			return isLanguages ? ['مهندسة هدير', 'طالب جديد'] : this.subscriptionSupervisors;
		}
		get subscriptionGroupTypeOptions(): string[] {
			const subscriptionPages = ['subscription-engineering-ar', 'subscription-engineering-en', 'subscription-computers-ar', 'subscription-computers-en'] as CmsPageKey[];
			const configuredLabels = subscriptionPages.flatMap(pageKey => {
				const page = cmsPageDefaults[pageKey] as any;
				return Array.isArray(page?.subscriptionDetails?.pricingGroups)
					? page.subscriptionDetails.pricingGroups.map((group: any) => String(group?.label || '').trim()).filter(Boolean)
					: [];
			});
			const savedRequestLabels = [
				...this.subscriptionKnownGroupTypes,
				...this.subscriptionRequests.map(item => String(item.groupType || '').trim()).filter(Boolean)
			];
			const labels = [...configuredLabels, ...savedRequestLabels];
			return Array.from(new Map(labels.map(label => [label.toLocaleLowerCase('en-US'), label])).values());
		}
		get subscriptionPaymentRecipientOptions(): string[] {
			const subscriptionPages = ['subscription-engineering-ar', 'subscription-engineering-en', 'subscription-computers-ar', 'subscription-computers-en'] as CmsPageKey[];
			const configuredNumbers = subscriptionPages.flatMap(pageKey => {
				const page = cmsPageDefaults[pageKey] as any;
				return Array.isArray(page?.subscriptionDetails?.vodafoneNumbers)
					? page.subscriptionDetails.vodafoneNumbers.map((wallet: any) => String(wallet?.number || '').trim()).filter(Boolean)
					: [];
			});
			const savedNumbers = this.subscriptionRequests.map(item => String(item.paymentRecipient || '').trim()).filter(Boolean);
			return Array.from(new Map([...configuredNumbers, ...savedNumbers].map(value => [value, value])).values());
		}
	subscriptionPage = 1; subscriptionPages = 1; subscriptionPageNumbers: PaginationItem[] = [1]; subscriptionTotal = 0; isLoadingSubscriptionRequests = false; isSavingSubscription = false;
	subscriptionKnownGroupTypes: string[] = [];
	private subscriptionSearchTimer?: ReturnType<typeof setTimeout>;
	subscriptionPendingIssue: SubscriptionRequest | null = null; subscriptionIssueDraft = ''; subscriptionPendingView: SubscriptionRequest | null = null; subscriptionPendingNote: SubscriptionRequest | null = null; subscriptionPendingDelete: SubscriptionRequest | null = null; subscriptionSchoolPopupText: string | null = null; subscriptionNoteDraft = ''; isSavingSubscriptionNote = false; private subscriptionNotePreviousOverflow = ''; subscriptionPendingEdit: SubscriptionRequest | null = null; subscriptionEditDraft: SubscriptionRequestEditDraft = { program: '', name: '', whatsapp: '', telegram: '', supervisor: '', groupType: '', paymentRecipient: '', transferFrom: '', transferAt: '', school: '' }; isSavingSubscriptionEdit = false; private subscriptionEditPreviousOverflow = ''; subscriptionIssueMessageSelections: string[] = [];
	subscriptionEditValidationError = '';
	subscriptionEditPhoneTouched: Record<'whatsapp' | 'telegram' | 'paymentRecipient' | 'transferFrom', boolean> = { whatsapp: false, telegram: false, paymentRecipient: false, transferFrom: false };
	readonly subscriptionIssueMessageOptions = [
		{ key: 'transfer', label: 'مشكلة رقم التحويل (اللي حول منه)', message: 'الرقم اللي حول منه مش ظاهر عندي في التحويلات\nاستأذنك ترجع للراجل اللي حولت منه عشان بيكون عنده كذا رقم للتحويل' },
		{ key: 'identity', label: 'مشكلة صورة البطاقة غير واضحة أو خاطئة', message: 'هندسة استأذنك تبعت بطاقتك كاملة والصورة تكون واضحة\nأو لو رافع شهادة الميلاد\nفين بطاقتك؟' },
		{ key: 'receipt', label: 'مشكلة سكرين الدفع', message: 'هندسة سكرين الدفع مش مرفوع\nاستأذنك تبعته عشان نكمل مراجعه البيانات' }
	];
	subscriptionDocumentPreviewUrls: Record<string, string> = {};
	subscriptionDocumentModal: { item: SubscriptionRequest; kind: 'payment_receipt' | 'identity_card'; url: string; mimeType: string } | null = null;
	subscriptionDocumentLoading = false;
	private subscriptionDocumentPreviousOverflow = '';
	private subscriptionViewPreviousOverflow = '';
	isLoadingFreeCodeDetail = false;
	isLoadingFreeCodeRequests = false;
	isSavingFreeCodeSettings = false;
	wheelPage = 1;
	wheelPages = 1;
	wheelPageNumbers: PaginationItem[] = [1];
	wheelTotal = 0;
	feedbacks: Feedback[] = [];
	feedbackPage = 1;
	feedbackPages = 1;
	feedbackPageNumbers: PaginationItem[] = [1];
	feedbackTotal = 0;
	analyticsTotal: number | null = null;
	schoolsTotal: number | null = null;
	newsTotal: number | null = null;
	private sidebarCountsLoaded = false;
	readonly expandedFeedbackIds = new Set<string>();
	readonly expandedSubscriptionSchoolIds = new Set<string>();
	feedbackSearch = '';
	feedbackStatus = '';
	readonly feedbackStatuses: Feedback['status'][] = ['new', 'reviewed', 'published', 'archived'];
	readonly feedbackStatusLabels: Record<string, string> = { new: 'جديد', reviewed: 'تمت المراجعة', published: 'منشور', archived: 'مؤرشف' };
	isLoadingFeedback = false;
	isLoadingOverview = false;
	feedbackLoaded = false;
	adminUsers: AdminUser[] = [];
	adminUserDraft = { username: '', password: '', permissions: [] as string[] };
	isAdminUserCreateOpen = false;
	showAdminUserPassword = false;
	adminUserFormError = '';
	adminUserPasswordDraft: Record<string, string> = {};
	adminUserPasswordVisibility: Record<string, boolean> = {};
	adminPasswordModalUser: AdminUser | null = null;
	adminPasswordModalDraft = '';
	adminPasswordModalVisible = false;
	adminPermissionModalUser: AdminUser | null = null;
	adminUserPermissionDraft: Record<string, string[]> = {};
	adminPermissionEdit: Record<string, boolean> = {};
	isLoadingAdminUsers = false;
	isLoadingPrograms = false;
	isLoadingWheelClaims = false;
	private overviewLoaded = false;
	private overviewRequestId = 0;
	leadsLoaded = false;
	private programsLoaded = false;
	private wheelClaimsLoaded = false;
	private adminUsersLoaded = false;
	get adminPageOptions(): PageOption[] { return cmsPageOptions.filter(page => !this.hiddenAdminPageKeys.has(page.key)); }
	readonly adminFeatureOptions = [{ key: 'leads', title: 'الليدز' }, { key: 'customers', title: 'العملاء' }, { key: 'wheel', title: 'نتائج العجلة' }, { key: 'free-codes', title: 'طلبات الأكواد المجانية' }, { key: 'subscription-requests', title: 'طلبات الاشتراك' }, { key: 'subscription-codes', title: 'أكواد الاشتراك' }, { key: 'subscription-renewal-analysis', title: 'تحليل عدم التجديد' }, { key: 'feedback', title: 'آراء الطلاب' }, { key: 'analytics', title: 'تحليل الموقع' }, { key: 'finance', title: 'الحسابات والمصروفات' }, { key: 'finance-payroll', title: 'كشف الرواتب' }, { key: 'finance-studio', title: 'حسابات الاستوديو' }, { key: 'finance-application', title: 'حسابات الأبلكيشن' }];
	wheelSearch = '';
	wheelGift = '';
	wheelProgram = '';
	wheelDateFrom = '';
	wheelDateTo = '';
	wheelFiltersOpen = false;
	leadsFiltersOpen = false;
	readonly wheelGiftOptions = ['', '50 جنيه', '100 جنيه', '200 جنيه', 'خصم 10%', 'خصم 15%', 'خصم 20%', 'حظ سعيد'];
	leadSearch = '';
	leadStatus = '';
	leadSource = '';
	leadPlatform = '';
	leadCampaign = '';
	leadProgram = '';
	leadDateFrom = '';
	leadDateTo = '';
	readonly leadSourceOptions = ['', 'فيسبوك', 'إنستجرام', 'تيك توك', 'يوتيوب', 'ترشيح من صديق', 'أخرى'];
	displayProgramLabel(value: string): string { return displayProgramLabel(value); }
	readonly defaultLeadProgramOptions = ['', 'معادلة هندسة عربي', 'معادلة حاسبات عربي', 'معادلة هندسة لغات', 'معادلة حاسبات لغات'];
	leadProgramOptions = [...this.defaultLeadProgramOptions];
	leadsPage = 1;
	copiedLeadWhatsapp = '';
	copiedSubscriptionCode = '';
	copiedSubscriptionTransferFrom = '';
	copiedSubscriptionTelegram = '';
	copiedSubscriptionParentWhatsapp = '';
	leadsPages = 1;
	leadPageNumbers: PaginationItem[] = [1];
	leadsTotal = 0;
	leadsNewCount = 0;
	leadsFollowUpCount = 0;
	leadsSlaLateCount = 0;
	readonly leadsSlaHours = 24;
	leadStatuses = ['new', 'batch_28', 'contacted', 'no_response', 'interested', 'registered', 'free_code', 'not_interested', 'follow_up', 'closed'];
	readonly leadStatusLabels: Record<string, string> = { new: 'جديد', batch_28: 'دفعة 28', contacted: 'مكثف', no_response: 'لم يرد', interested: 'مهتم', registered: 'مسجل', free_code: 'كود مجاني', not_interested: 'غير مهتم', follow_up: 'متابعة', closed: 'مغلق', converted: 'تم التحويل' };
	programDraft: Partial<Program> = { name: '', slug: '', category: '', language: 'ar', price: 0, enrollmentStatus: 'open', isActive: true };
	editingProgramId: string | null = null;
	private readonly hiddenAdminPageKeys = new Set<CmsPageKey>([
		'home',
		'faq',
		'contact',
		'requirements',
		'success-stories',
		'feedback',
		'engineers'
	]);
	pageOptions: PageOption[] = cmsPageOptions.filter(page => !this.hiddenAdminPageKeys.has(page.key));

	selectedPageKey: CmsPageKey = 'batch-2027';
	currentContent: unknown = null;
	newsPendingDeletion: NewsItem | null = null;
	statusMessage = '';
	errorMessage = '';
	adminUsername = '';
	openAdminActionUser: string | null = null;
	get openAdminUser(): AdminUser | null { return this.adminUsers.find(user => user.username === this.openAdminActionUser) || null; }
	siteMaintenance = false;
	isSavingSiteMode = false;
	isSaving = false;
	isLoading = false;
	isLoadingLeads = false;
	leadPendingDeletion: Lead | null = null;
	leadPendingNote: Lead | null = null;
	leadPendingReadNote: Lead | null = null;
	leadPendingView: Lead | null = null;
	openLeadActionMenuId: string | null = null;
	get openLeadAction(): Lead | null { return this.leads.find(lead => lead.id === this.openLeadActionMenuId) || null; }
	openSubscriptionActionMenuId: string | null = null;
	get openSubscriptionAction(): SubscriptionRequest | null { return this.subscriptionRequests.find(item => item.id === this.openSubscriptionActionMenuId) || null; }
	leadNoteDraft = '';
	isSavingLeadNote = false;
	wheelPendingDeletion: WheelClaim | null = null;
	wheelPendingNote: WheelClaim | null = null;
	wheelPendingReadNote: WheelClaim | null = null;
	wheelPendingView: WheelClaim | null = null;
	wheelNoteDraft = '';
	isSavingWheelNote = false;
	openWheelActionMenuId: string | null = null;
	get openWheelAction(): WheelClaim | null { return this.wheelClaims.find(claim => claim.token === this.openWheelActionMenuId) || null; }
	pageSummaries: Record<string, { hasContent: boolean; updatedAt?: string }> = {};
	private pendingCmsNavigation = false;
	private leadsRequestId = 0;
	private pageLoadRequestId = 0;
	private authStateReady = false;
	routeStateReady = false;

	constructor(
		private contentService: MonthlyContentService,
		private auth: AdminAuthService,
		readonly adminApi: AdminApiService,
		private router: Router,
		private route: ActivatedRoute,
		private seo: SeoService,
		private changeDetector: ChangeDetectorRef
	) {
		// Set the first rendered view from the URL so navigating to a CMS page
		// never paints the default "leads" view for a single frame.
		const pageKey = this.route.snapshot.paramMap.get('pageKey');
		if (pageKey && this.pageOptions.some(page => page.key === pageKey)) {
			this.activeView = 'cms';
			this.selectedPageKey = pageKey as CmsPageKey;
			this.subscriptionMenuOpen = pageKey.startsWith('subscription-');
			this.engagementMenuOpen = ['batch-2027', 'launch-offer'].includes(pageKey);
		}
	}

	private refreshView(): void {
		this.changeDetector.detectChanges();
	}

	openNewsDeleteDialog(item: NewsItem): void {
		this.newsPendingDeletion = item;
		this.refreshView();
	}

	closeNewsDeleteDialog(): void {
		this.newsPendingDeletion = null;
		this.refreshView();
	}

	confirmNewsDelete(): void {
		const item = this.newsPendingDeletion;
		const content = this.currentContent as { items?: NewsItem[] } | null;
		if (!item || !content?.items) return;

		const index = content.items.indexOf(item);
		if (index < 0) return;
		content.items.splice(index, 1);
		this.newsPendingDeletion = null;
		this.refreshView();
	}

	ngOnInit(): void {
		this.restoreSidebarState();
		this.adminUsername = this.auth.getUsername();
		if (this.auth.isAuthenticated()) {
			this.auth.loadCurrentUser().subscribe({
				next: user => { this.adminUsername = user.username || this.adminUsername; if (this.adminUsername === 'localadmin') this.subscriptionMenuOpen = true; this.authStateReady = true; this.syncRouteState(); void this.loadSidebarCounts(); this.refreshView(); },
				error: () => { this.authStateReady = true; this.syncRouteState(); void this.loadSidebarCounts(); this.refreshView(); }
			});
		} else {
			this.authStateReady = true;
		}
		this.seo.setTitle('لوحة تحكم الإدارة');
		this.seo.setRobots('noindex, nofollow, noarchive');
		this.refreshSummaries();
		this.feedbackRefreshTimer = setInterval(() => {
			if (this.activeView === 'feedback' && !this.isLoadingFeedback) this.loadFeedback(true);
		}, 15000);
		this.route.paramMap.subscribe(() => {
			if (!this.authStateReady) return;
			this.syncRouteState();
		});
		this.route.queryParamMap.subscribe(() => {
			if (!this.authStateReady || !this.routeStateReady) return;
			this.syncRouteState();
		});
	}

	private async loadSidebarCounts(): Promise<void> {
		if (this.sidebarCountsLoaded || this.auth.getRole() !== 'admin') return;
		this.sidebarCountsLoaded = true;
		const tasks: Promise<unknown>[] = [];
		try {
			if (this.auth.canAccessFeature('feedback')) {
				tasks.push(firstValueFrom(this.adminApi.listFeedback('', '', 1, 1)).then(feedback => {
					this.feedbackTotal = feedback.pagination?.total ?? feedback.data?.length ?? 0;
					this.feedbackLoaded = true;
					this.refreshView();
				}));
			}
			if (this.auth.canAccessFeature('analytics')) {
				const today = new Date().toISOString().slice(0, 10);
				const from = new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10);
				tasks.push(firstValueFrom(this.adminApi.getAnalyticsSummary(from, today)).then(analytics => {
					this.analyticsTotal = Number(analytics.sessions || 0);
					this.refreshView();
				}));
			}
			if (this.fullAdminAccount || this.canAccessPage('schools')) {
				tasks.push(firstValueFrom(this.contentService.loadPageState<any>('schools', { items: DEFAULT_SCHOOLS }, { emitFallback: true })).then(schools => {
					this.schoolsTotal = Array.isArray(schools?.items) ? schools.items.length : 0;
					this.refreshView();
				}));
			}
			if (this.fullAdminAccount || this.canAccessPage('news-equation')) {
				tasks.push(firstValueFrom(this.contentService.loadPageState<any>('news-equation', cmsPageDefaults['news-equation'], { emitFallback: true })).then(news => {
					this.newsTotal = Array.isArray(news?.items) ? news.items.length : 0;
					this.refreshView();
				}));
			}
			if (this.auth.canAccessFeature('wheel')) {
				tasks.push(firstValueFrom(this.adminApi.listWheelClaims({ page: 1, limit: 1 })).then(wheel => {
					this.wheelTotal = wheel.pagination?.total ?? wheel.total ?? 0;
					this.refreshView();
				}));
			}
			if (this.auth.canAccessFeature('free-codes')) {
				tasks.push(firstValueFrom(this.adminApi.listFreeCodeRequests(1, 1)).then(freeCodes => {
					this.freeCodeTotal = freeCodes.pagination?.total ?? freeCodes.total ?? 0;
					this.refreshView();
				}));
			}
			if (this.auth.canAccessFeature('subscription-requests')) {
				tasks.push(firstValueFrom(this.adminApi.listSubscriptionRequests({ page: 1, limit: 1 })).then(subscriptions => {
					this.subscriptionTotal = subscriptions.pagination?.total ?? subscriptions.total ?? 0;
					this.refreshView();
				}));
			}
		} catch {
			// Sidebar badges must never prevent the main admin view from loading.
		}
		await Promise.allSettled(tasks);
		this.refreshView();
	}

	ngOnDestroy(): void {
		this.persistSidebarState();
		if (this.feedbackRefreshTimer) {
			clearInterval(this.feedbackRefreshTimer);
			this.feedbackRefreshTimer = null;
		}
		this.closeSubscriptionDocument(false);
	}

	private syncRouteState(): void {
		this.closeActionMenus();
		const params = this.route.snapshot.paramMap;
		const pageKey = this.resolvePageKey(params.get('pageKey'));
			const isCmsNavigation = this.pendingCmsNavigation;
			this.selectedPageKey = pageKey;
			if (this.pendingCmsNavigation) {
				this.activeView = 'cms';
				this.pendingCmsNavigation = false;
			} else {
				const requestedView = this.resolveDataView(this.route.snapshot.queryParamMap.get('view'));
				const hasCmsRoute = !!this.route.snapshot.paramMap.get('pageKey');
				const canOpenCmsPage = hasCmsRoute && this.auth.canAccessPage(pageKey);
			if (this.auth.getRole() === 'admin') {
				// A CMS page in the URL is authoritative. Ignore any stale query view
				// so refreshes and repeated route-sync events cannot switch it to leads.
				this.activeView = canOpenCmsPage ? 'cms' : requestedView || 'leads';
				// Load only the visible section. Loading every admin section at once
				// exhausts the production database connection pool and makes one of
				// the otherwise unrelated requests fail intermittently.
				if (this.activeView === 'overview') this.loadOverview();
				if (this.activeView === 'leads') this.loadLeads();
				if (this.activeView === 'customers') this.loadCustomers();
				// Keep the sidebar badges useful on every admin view.
				if (this.auth.canAccessFeature('leads') && this.activeView !== 'leads') this.loadLeads();
				if (this.auth.canAccessFeature('customers') && this.activeView !== 'customers') this.loadCustomers();
				if (this.activeView === 'feedback') this.loadFeedback();
				if (this.activeView === 'programs') this.loadPrograms();
				if (this.activeView === 'wheel') this.loadWheelClaims();
				if (this.activeView === 'free-codes') this.loadFreeCodeRequests();
				if (this.activeView === 'subscription-requests') this.loadSubscriptionRequests();
				if (this.activeView === 'subscription-codes') this.loadSubscriptionCampaigns();
				if (this.activeView === 'subscription-renewal-analysis') this.loadSubscriptionRenewalCampaigns();
				if (this.activeView === 'admins') this.loadAdminUsers();
				this.loadSiteMode();
				} else if (canOpenCmsPage) {
					this.activeView = 'cms';
				} else if (this.auth.getRole() === 'employee') {
					this.activeView = 'finance-payroll';
				} else if (this.auth.isLeadsOnly() || this.auth.canAccessFeature('leads') || this.auth.canAccessFeature('customers') || this.auth.canAccessFeature('wheel') || this.auth.canAccessFeature('free-codes') || this.auth.canAccessFeature('subscription-requests') || this.auth.canAccessFeature('subscription-codes') || this.auth.canAccessFeature('subscription-renewal-analysis') || this.auth.canAccessFeature('feedback') || this.auth.canAccessFeature('analytics') || this.auth.canAccessFeature('finance') || this.auth.canAccessFeature('finance-payroll') || this.auth.canAccessFeature('finance-studio') || this.auth.canAccessFeature('finance-application')) {
					const canLoadLeads = this.auth.canAccessFeature('leads');
					const canLoadCustomers = this.auth.canAccessFeature('customers');
					const canLoadWheel = this.auth.canAccessFeature('wheel');
					const canLoadFreeCodes = this.auth.canAccessFeature('free-codes');
					const canLoadSubscriptionRequests = this.auth.canAccessFeature('subscription-requests');
					const canLoadSubscriptionCodes = this.auth.canAccessFeature('subscription-codes');
					const canLoadSubscriptionRenewalAnalysis = this.auth.canAccessFeature('subscription-renewal-analysis');
					const canLoadFeedback = this.auth.canAccessFeature('feedback');
					const canLoadFinance = this.auth.canAccessFeature('finance');
					const canLoadPayroll = this.auth.canAccessFeature('finance-payroll');
					const canLoadStudio = this.auth.canAccessFeature('finance-studio');
					const canLoadApplication = this.auth.canAccessFeature('finance-application');
					const canLoadAnalytics = this.auth.canAccessFeature('analytics');
					const defaultView = canLoadLeads ? 'leads' : canLoadCustomers ? 'customers' : canLoadWheel ? 'wheel' : canLoadFreeCodes ? 'free-codes' : canLoadSubscriptionRequests ? 'subscription-requests' : canLoadSubscriptionCodes ? 'subscription-codes' : canLoadSubscriptionRenewalAnalysis ? 'subscription-renewal-analysis' : canLoadFeedback ? 'feedback' : canLoadAnalytics ? 'analytics' : canLoadFinance ? 'finance' : canLoadPayroll ? 'finance-payroll' : canLoadStudio ? 'finance-studio' : canLoadApplication ? 'finance-application' : 'feedback';
					this.activeView = requestedView || defaultView;
					if (canLoadLeads) this.loadLeads();
					if (canLoadCustomers) this.loadCustomers();
					if (canLoadWheel) this.loadWheelClaims();
					if (canLoadFreeCodes) this.loadFreeCodeRequests();
					if (canLoadSubscriptionRequests) this.loadSubscriptionRequests();
					if (canLoadSubscriptionCodes) this.loadSubscriptionCampaigns();
					if (canLoadSubscriptionRenewalAnalysis) this.loadSubscriptionRenewalCampaigns();
					if (canLoadFeedback) this.loadFeedback();
				} else {
					this.activeView = 'cms';
				}
			}
		if (this.activeView === 'finance' || this.activeView === 'finance-payroll' || this.activeView === 'finance-studio' || this.activeView === 'finance-application' || (this.activeView === 'cms' && pageKey === 'employees')) this.financeMenuOpen = true;
		if (this.activeView === 'subscription-requests' || this.activeView === 'subscription-codes' || this.activeView === 'subscription-renewal-analysis') this.subscriptionMenuOpen = true;
		if (!isCmsNavigation && this.activeView === 'cms') this.loadPage(pageKey);
		this.trackAdminPage(pageKey);
		this.routeStateReady = true;
	}

	private trackAdminPage(pageKey = ''): void {
		const key = this.activeView === 'cms' ? `cms:${pageKey || this.selectedPageKey}` : this.activeView;
		if (!key || key === this.trackedAdminView) return;
		this.trackedAdminView = key;
		const labels: Record<string, string> = { overview: 'الرئيسية', leads: 'الليدز', customers: 'العملاء', feedback: 'آراء الطلاب', programs: 'البرامج', wheel: 'العجلة', 'free-codes': 'الأكواد المجانية', 'subscription-requests': 'طلبات الاشتراك', 'subscription-codes': 'أكواد الاشتراك', 'subscription-renewal-analysis': 'تحليل عدم التجديد', admins: 'حسابات الأدمن', analytics: 'تحليل الموقع', finance: 'الحسابات والرواتب', 'finance-payroll': 'الرواتب', 'finance-studio': 'حسابات الاستوديو', 'finance-application': 'حسابات التطبيق' };
		const label = this.activeView === 'cms' ? `صفحة ${pageKey || this.selectedPageKey}` : labels[this.activeView] || this.activeView;
		void this.adminApi.recordAdminPageView(`/admin${this.activeView === 'cms' ? `/${pageKey || this.selectedPageKey}` : `?view=${this.activeView}`}`, label).subscribe({ error: () => undefined });
	}

	loadSiteMode(): void {
		if (this.auth.getRole() !== 'admin') return;
		this.adminApi.getSiteMode().subscribe({ next: value => { this.siteMaintenance = value.maintenance; this.refreshView(); }, error: err => this.handleApiError(err) });
	}

	toggleSiteMaintenance(): void {
		if (this.isSavingSiteMode) return;
		const nextValue = !this.siteMaintenance;
		const message = nextValue
			? 'سيتم إيقاف الموقع أمام الزوار وإظهار صفحة التحديثات. هل تريد المتابعة؟'
			: 'سيتم فتح الموقع أمام الزوار مرة أخرى. هل تريد المتابعة؟';
		if (!window.confirm(message)) return;
		this.isSavingSiteMode = true;
		this.adminApi.setSiteMaintenance(nextValue).pipe(finalize(() => { this.isSavingSiteMode = false; this.refreshView(); })).subscribe({
			next: value => { this.siteMaintenance = value.maintenance; this.statusMessage = value.maintenance ? 'تم قفل الموقع أمام الزوار.' : 'تم فتح الموقع أمام الزوار.'; },
			error: err => {
				this.subscriptionEditValidationError = err?.error?.message || 'تعذر حفظ التعديلات.';
				this.errorMessage = '';
				this.refreshView();
			}
		});
	}

	setView(view: AdminDataView | 'cms'): void {
		this.closeActionMenus();
		this.statusMessage = '';
		this.errorMessage = '';
		if (this.employeeAccount && !this.canManageEmployees && view !== 'finance-payroll' && view !== 'cms') return;
		if (view === 'leads' && !this.auth.canAccessFeature('leads')) return;
		if (view === 'customers' && !this.auth.canAccessFeature('customers')) return;
		if (view === 'wheel' && !this.auth.canAccessFeature('wheel')) return;
		if (view === 'free-codes' && !this.auth.canAccessFeature('free-codes')) return;
		if (view === 'subscription-requests' && !this.auth.canAccessFeature('subscription-requests')) return;
		if (view === 'subscription-codes' && !this.auth.canAccessFeature('subscription-codes')) return;
		if (view === 'subscription-renewal-analysis' && !this.auth.canAccessFeature('subscription-renewal-analysis')) return;
		if (view === 'feedback' && !this.auth.canAccessFeature('feedback')) return;
		if (view === 'analytics' && !this.auth.canAccessFeature('analytics') && this.adminUsername !== 'localadmin') return;
		if (view === 'finance' && !this.auth.canAccessFeature('finance')) return;
		if (view === 'finance-payroll' && !this.auth.canAccessFeature('finance-payroll')) return;
		if (view === 'finance-studio' && !this.auth.canAccessFeature('finance-studio')) return;
		if (view === 'finance-application' && !this.auth.canAccessFeature('finance-application')) return;
		if (view === 'finance' || view === 'finance-payroll' || view === 'finance-studio' || view === 'finance-application') this.financeMenuOpen = true;
		if (view === 'wheel' || view === 'free-codes') this.engagementMenuOpen = true;
		if (view === 'subscription-requests' || view === 'subscription-codes' || view === 'subscription-renewal-analysis') this.subscriptionMenuOpen = true;
		if (view !== 'cms' && view !== 'leads' && view !== 'customers' && view !== 'wheel' && view !== 'free-codes' && view !== 'subscription-requests' && view !== 'subscription-codes' && view !== 'subscription-renewal-analysis' && view !== 'feedback' && view !== 'analytics' && view !== 'finance' && view !== 'finance-payroll' && view !== 'finance-studio' && view !== 'finance-application' && this.auth.getRole() !== 'admin') return;
		if (this.activeView === view) {
			this.closeSidebar();
			return;
		}
		this.closeSidebar();
		this.activeView = view;
		this.statusMessage = '';
		this.errorMessage = '';
		if (view !== 'cms') {
			void this.router.navigate(['/admin'], {
				queryParams: { view: view === 'overview' ? null : view },
				replaceUrl: true
			});
		}
		if (view === 'overview') this.loadOverview();
		if (view === 'leads') this.loadLeads();
		if (view === 'customers') this.loadCustomers();
		if (view === 'programs') this.loadPrograms();
		if (view === 'wheel') this.loadWheelClaims();
		if (view === 'free-codes') this.loadFreeCodeRequests();
		if (view === 'subscription-requests') this.loadSubscriptionRequests();
		if (view === 'subscription-codes') this.loadSubscriptionCampaigns();
		if (view === 'subscription-renewal-analysis') this.loadSubscriptionRenewalCampaigns();
		if (view === 'feedback') this.loadFeedback();
		if (view === 'admins') this.loadAdminUsers();
	}
	openSiteAnalysis(): void { this.setView('analytics'); }
	toggleEngagementMenu(): void { this.engagementMenuOpen = !this.engagementMenuOpen; }
	toggleSubscriptionMenu(): void { this.subscriptionMenuOpen = !this.subscriptionMenuOpen; }
	toggleFinanceMenu(): void { this.financeMenuOpen = !this.financeMenuOpen; }
	openEmployeesFromFinance(): void {
		if (!this.canAccessPage('employees')) return;
		this.financeMenuOpen = true;
		this.closeSidebar();
		this.activeView = 'cms';
		this.selectedPageKey = 'employees';
		this.loadPage('employees');
		this.pendingCmsNavigation = true;
		void this.router.navigateByUrl('/admin/employees', { replaceUrl: true });
	}
	openEmployeeFromPayroll(employeeId: number): void {
		if (!this.canAccessPage('employees') || !Number.isInteger(employeeId) || employeeId < 1) return;
		this.financeMenuOpen = true;
		this.closeSidebar();
		this.activeView = 'cms';
		this.selectedPageKey = 'employees';
		this.loadPage('employees');
		this.pendingCmsNavigation = true;
		void this.router.navigate(['/admin', 'employees'], { fragment: `employee-${employeeId}`, replaceUrl: true });
	}
	loadAdminUsers(force = false): void {
		if (this.isLoadingAdminUsers || (this.adminUsersLoaded && !force)) return;
		this.isLoadingAdminUsers = true;
		this.adminApi.listAdminUsers().pipe(timeout({ each: 15000 }), finalize(() => { this.isLoadingAdminUsers = false; this.refreshView(); })).subscribe({ next: result => { this.adminUsers = result.data; this.adminUserPermissionDraft = Object.fromEntries(result.data.map(user => [user.username, [...user.permissions]])); this.adminUsersLoaded = true; this.refreshView(); }, error: err => { this.handleApiError(err); this.refreshView(); } });
	}
	createAdminUser(): void {
		const username = this.adminUserDraft.username.trim();
		const password = this.adminUserDraft.password;
		this.adminUserFormError = '';
		if (!/^[a-zA-Z0-9][a-zA-Z0-9._@+-]{2,79}$/.test(username)) { this.adminUserFormError = 'اسم المستخدم يجب أن يبدأ بحرف أو رقم، ومن 3 إلى 80 حرفاً، بدون مسافات.'; return; }
		if (password.length < 10) { this.adminUserFormError = 'كلمة المرور يجب أن تكون 10 أحرف على الأقل.'; return; }
		this.adminApi.createAdminUser({ ...this.adminUserDraft, username }).subscribe({ next: user => { this.adminUsers = [user, ...this.adminUsers]; this.adminUserDraft = { username: '', password: '', permissions: [] }; this.showAdminUserPassword = false; this.isAdminUserCreateOpen = false; this.statusMessage = 'تم إنشاء الحساب بدون تخزين كلمة المرور كنص مكشوف.'; }, error: err => this.handleApiError(err) });
	}
	openAdminUserCreate(): void { this.adminUserDraft = { username: '', password: '', permissions: [] }; this.adminUserFormError = ''; this.showAdminUserPassword = false; this.isAdminUserCreateOpen = true; this.refreshView(); }
	closeAdminUserCreate(): void { this.isAdminUserCreateOpen = false; this.adminUserDraft = { username: '', password: '', permissions: [] }; this.adminUserFormError = ''; this.showAdminUserPassword = false; this.refreshView(); }
	toggleAdminPermission(target: string[] | null, pageKey: string): void { if (!target) return; const index = target.indexOf(pageKey); if (index >= 0) target.splice(index, 1); else target.push(pageKey); }
	setAdminPassword(user: AdminUser): void {
		const password = this.adminUserPasswordDraft[user.username] || '';
		if (!password) { this.errorMessage = 'اكتب كلمة المرور الجديدة أولاً.'; return; }
		this.adminApi.updateAdminUser(user.username, { password }).subscribe({ next: () => { this.adminUserPasswordDraft[user.username] = ''; this.statusMessage = 'تم تغيير كلمة المرور.'; }, error: err => this.handleApiError(err) });
	}
	openAdminPermissionModal(user: AdminUser): void { this.adminPermissionModalUser = user; this.adminUserPermissionDraft[user.username] = [...user.permissions]; this.adminPermissionEdit[user.username] = true; this.openAdminActionUser = null; }
	closeAdminPermissionModal(): void { if (this.adminPermissionModalUser) this.cancelAdminPermissionEdit(this.adminPermissionModalUser); this.adminPermissionModalUser = null; }
	openAdminPasswordModal(user: AdminUser): void { this.adminPasswordModalUser = user; this.adminPasswordModalDraft = ''; this.adminPasswordModalVisible = false; this.openAdminActionUser = null; }
	closeAdminPasswordModal(): void { this.adminPasswordModalUser = null; this.adminPasswordModalDraft = ''; this.adminPasswordModalVisible = false; }
	saveAdminPasswordModal(): void {
		if (!this.adminPasswordModalUser) return;
		const user = this.adminPasswordModalUser;
		const password = this.adminPasswordModalDraft.trim();
		if (!password) { this.errorMessage = 'اكتب كلمة المرور الجديدة أولاً.'; return; }
		if (password.length < 10) { this.errorMessage = 'كلمة المرور يجب أن تكون 10 أحرف على الأقل.'; return; }
		this.adminApi.updateAdminUser(user.username, { password }).subscribe({ next: () => { this.statusMessage = 'تم تغيير كلمة المرور.'; this.errorMessage = ''; this.closeAdminPasswordModal(); }, error: err => this.handleApiError(err) });
	}
	saveAdminPermissions(user: AdminUser): void {
		this.adminApi.updateAdminUser(user.username, { permissions: this.adminUserPermissionDraft[user.username] || user.permissions }).subscribe({ next: updated => { user.permissions = updated.permissions; this.adminPermissionEdit[user.username] = false; this.statusMessage = 'تم تحديث الصفحات المسموحة.'; this.closeAdminPermissionModal(); }, error: err => this.handleApiError(err) });
	}
	toggleAdminPermissionEdit(username: string): void { this.adminPermissionEdit[username] = !this.adminPermissionEdit[username]; }
	cancelAdminPermissionEdit(user: AdminUser): void { this.adminUserPermissionDraft[user.username] = [...user.permissions]; this.adminPermissionEdit[user.username] = false; }
	getAdminPermissionLabels(user: AdminUser): string[] {
		const keys = this.adminUserPermissionDraft[user.username] || user.permissions;
		return [...this.adminFeatureOptions.map(item => ({ key: item.key, title: item.title })), ...this.adminPageOptions.map(item => ({ key: item.key, title: item.title }))].filter(item => keys.includes(item.key)).map(item => item.title);
	}
	removeAdminUser(user: AdminUser): void {
		if (!window.confirm(`حذف حساب ${user.username}؟`)) return;
		this.adminApi.deleteAdminUser(user.username).subscribe({ next: () => { this.adminUsers = this.adminUsers.filter(item => item.username !== user.username); this.statusMessage = 'تم حذف الحساب.'; }, error: err => this.handleApiError(err) });
	}
	toggleAdminActionMenu(username: string, event?: MouseEvent): void {
		const shouldOpen = this.openAdminActionUser !== username;
		this.openAdminActionUser = shouldOpen ? username : null;
		if (!shouldOpen) return;
		const trigger = event?.currentTarget as HTMLElement | null;
		if (!trigger) return;
		const adminIndex = this.adminUsers.findIndex(user => user.username === username);
		this.positionActionMenu(trigger, '--admin-actions-top', '--admin-actions-left', 170, 145, '.admin-actions-popover', () => this.findActionTrigger(adminIndex));
	}
	@HostListener('document:click', ['$event'])
	closeActionMenusOnOutsideClick(event: MouseEvent): void {
		const target = event.target as HTMLElement | null;
		if (target?.closest('.lead-actions-menu__trigger, .lead-actions-menu__panel, .admin-actions-popover, .school-actions-trigger, .school-actions-popover, .customer-actions-menu')) return;
		this.closeActionMenus();
	}
	@HostListener('window:scroll')
	@HostListener('document:scroll')
	@HostListener('document:wheel')
	@HostListener('document:touchmove')
	@HostListener('window:resize')
	closeActionMenusOnViewportMove(): void {
		this.closeActionMenus();
	}
	private closeActionMenus(): void {
		if (this.openLeadActionMenuId === null && this.openWheelActionMenuId === null && this.openAdminActionUser === null && this.openCustomerActionMenuId === null && this.openSubscriptionActionMenuId === null) return;
		this.openLeadActionMenuId = null;
		this.openWheelActionMenuId = null;
		this.openAdminActionUser = null;
		this.openCustomerActionMenuId = null;
		this.openSubscriptionActionMenuId = null;
		this.refreshView();
	}
	loadFeedback(force = false): void {
		if ((this.isLoadingFeedback && !force) || (this.feedbackLoaded && !force)) return;
		this.isLoadingFeedback = true;
		this.statusMessage = '';
		this.errorMessage = '';
		this.adminApi.listFeedback(this.feedbackSearch.trim(), this.feedbackStatus, this.feedbackPage, 20).pipe(
			timeout({ each: 15000 }),
			finalize(() => { this.isLoadingFeedback = false; this.refreshView(); })
		).subscribe({
			next: result => { this.feedbacks = result.data; this.feedbackTotal = result.pagination.total; this.feedbackPages = result.pagination.pages || 1; this.feedbackPageNumbers = this.buildPaginationItems(this.feedbackPage, this.feedbackPages); this.feedbackLoaded = true; this.statusMessage = 'تم تحديث الآراء بنجاح.'; this.refreshView(); },
			error: err => { this.handleApiError(err); this.refreshView(); }
	});
	}
	searchFeedback(): void { this.feedbackPage = 1; this.loadFeedback(true); }
	goToFeedbackPage(page: number | string): void { if (typeof page !== 'number') return; const nextPage = Math.min(Math.max(Math.trunc(page) || 1, 1), this.feedbackPages); if (nextPage === this.feedbackPage && this.feedbackLoaded) return; this.feedbackPage = nextPage; this.loadFeedback(true); }
	buildPaginationItems(currentPage: number, totalPages: number): PaginationItem[] {
		if (totalPages <= 7) return Array.from({ length: totalPages }, (_, index) => index + 1);
		const items: PaginationItem[] = [1];
		const start = Math.max(2, currentPage - 1);
		const end = Math.min(totalPages - 1, currentPage + 1);
		if (start > 2) items.push('…');
		for (let page = start; page <= end; page++) items.push(page);
		if (end < totalPages - 1) items.push('…');
		items.push(totalPages);
		return items;
	}
	updateFeedbackStatus(feedback: Feedback, status: Feedback['status']): void {
		this.adminApi.updateFeedback(feedback.id, status).subscribe({ next: updated => { feedback.status = updated.status; this.statusMessage = 'تم تحديث حالة الرأي.'; this.loadFeedback(true); }, error: err => this.handleApiError(err) });
	}
	feedbackPreview(message: string): string {
		return (message || '').trim().split(/\s+/).filter(Boolean).slice(0, 10).join(' ');
	}
	isLongFeedback(message: string): boolean {
		return (message || '').trim().split(/\s+/).filter(Boolean).length > 10;
	}
	isFeedbackExpanded(id: string): boolean {
		return this.expandedFeedbackIds.has(id);
	}
	toggleFeedbackMessage(id: string): void {
		if (this.expandedFeedbackIds.has(id)) this.expandedFeedbackIds.delete(id);
		else this.expandedFeedbackIds.add(id);
	}
	formatFeedbackStatus(status?: string): string { return this.feedbackStatusLabels[status || ''] || status || 'غير محدد'; }
	subscriptionSchoolPreview(school: string): string { return (school || '').trim().split(/\s+/).filter(Boolean).slice(0, 3).join(' '); }
	isLongSubscriptionSchool(school: string): boolean { return (school || '').trim().split(/\s+/).filter(Boolean).length > 3; }
	isSubscriptionSchoolExpanded(id: string): boolean { return this.expandedSubscriptionSchoolIds.has(id); }
	toggleSubscriptionSchool(id: string): void { if (this.expandedSubscriptionSchoolIds.has(id)) this.expandedSubscriptionSchoolIds.delete(id); else this.expandedSubscriptionSchoolIds.add(id); }

	loadOverview(force = false): void {
		if ((this.isLoadingOverview && !force) || (this.overviewLoaded && !force)) return;
		const requestId = ++this.overviewRequestId;
		this.isLoadingOverview = true;
		this.adminApi.getSummary().pipe(timeout({ each: 15000 }), finalize(() => { if (requestId === this.overviewRequestId) this.isLoadingOverview = false; this.refreshView(); })).subscribe({
			next: value => {
				if (requestId !== this.overviewRequestId) return;
				this.dashboard = value;
				this.overviewLoaded = true;
				this.leadProgramOptions = Array.from(new Set([...this.defaultLeadProgramOptions, ...Object.keys(value.byProgram || {})])).sort((a, b) => a.localeCompare(b, 'ar'));
				this.refreshView();
			},
			error: err => { if (requestId === this.overviewRequestId) this.handleApiError(err); this.refreshView(); }
		});
	}
	loadLeads(force = false): void {
		if ((this.isLoadingLeads && !force) || (this.leadsLoaded && !force)) return;
		const requestId = ++this.leadsRequestId;
		this.isLoadingLeads = true;
		this.statusMessage = '';
		this.errorMessage = '';
		this.adminApi.listLeads(this.leadSearch.trim(), this.leadStatus, this.leadSource, this.leadProgram, this.leadDateFrom, this.leadDateTo, this.leadsPage, 10, this.leadPlatform.trim(), this.leadCampaign.trim()).pipe(timeout({ each: 15000 }), finalize(() => { if (requestId === this.leadsRequestId) this.isLoadingLeads = false; this.refreshView(); })).subscribe({
			next: result => {
				if (requestId !== this.leadsRequestId) return;
				this.leads = result.data;
				this.leadsPages = result.pagination.pages || 1;
				this.leadPageNumbers = this.buildPaginationItems(this.leadsPage, this.leadsPages);
				this.leadsTotal = result.pagination.total;
				this.leadsNewCount = result.summary?.newCount ?? 0;
				this.leadsFollowUpCount = result.summary?.followUpCount ?? 0;
				this.leadsSlaLateCount = result.summary?.slaLateCount ?? 0;
				this.leadsLoaded = true;
				this.isLoadingLeads = false;
				this.statusMessage = 'تم تحديث بيانات الليدز بنجاح.';
				this.errorMessage = '';
				this.refreshView();
			},
			error: err => {
				if (requestId !== this.leadsRequestId) return;
				this.isLoadingLeads = false;
				this.handleApiError(err);
				this.refreshView();
			}
		});
	}
	loadCustomers(force = false): void {
		if ((this.isLoadingCustomers && !force) || (this.customersLoaded && !force)) return;
		this.isLoadingCustomers = true; this.adminApi.listCustomers(this.customerSearch.trim(), this.customerStatus, this.customersPage, 20).pipe(timeout({ each: 15000 }), finalize(() => { this.isLoadingCustomers = false; this.refreshView(); })).subscribe({
			next: result => { this.customers = result.data; this.customersTotal = result.pagination.total; this.customersPages = result.pagination.pages || 1; this.customerPageNumbers = this.buildPaginationItems(this.customersPage, this.customersPages); this.customersInterestedCount = result.summary?.interestedCount ?? this.customers.filter(customer => customer.status === 'interested').length; this.customersLoaded = true; this.statusMessage = 'تم تحديث بيانات العملاء.'; this.refreshView(); },
			error: err => this.handleApiError(err)
		});
	}
	searchCustomers(): void { this.customersPage = 1; this.loadCustomers(true); }
	changeCustomerPage(page: number): void { this.goToCustomerPage(page); }
	goToCustomerPage(page: number | string): void { if (typeof page !== 'number') return; const nextPage = Math.min(Math.max(Math.trunc(page) || 1, 1), this.customersPages); if (nextPage === this.customersPage && this.customersLoaded) return; this.customersPage = nextPage; this.loadCustomers(true); }
	formatCustomerStatus(status: string): string { return this.leadStatusLabels[status] || status || 'غير محدد'; }
	get customerNewCount(): number { return this.customers.filter(customer => customer.status === 'new').length; }
	get customerFollowUpCount(): number { return this.customers.filter(customer => customer.status === 'follow_up' || customer.status === 'no_response').length; }
	get customerSlaLateCount(): number {
		const cutoff = Date.now() - this.customerSlaHours * 60 * 60 * 1000;
		return this.customers.filter(customer => {
			if (customer.status !== 'new') return false;
			const createdAt = Date.parse(customer.createdAt);
			return Number.isFinite(createdAt) && createdAt < cutoff;
		}).length;
	}
	openCustomerImportInstructions(): void { this.customerImportInstructionsOpen = true; this.refreshView(); }
	closeCustomerImportInstructions(): void { this.customerImportInstructionsOpen = false; }
	importCustomers(event: Event): void {
		const file = (event.target as HTMLInputElement).files?.[0]; if (!file) return;
		this.adminApi.previewCustomers(file).subscribe({ next: result => { this.customerImportPreview = result; this.errorMessage = ''; }, error: err => this.handleApiError(err) });
		(event.target as HTMLInputElement).value = '';
	}
	confirmCustomerImport(): void { if (!this.customerImportPreview) return; const importId = this.customerImportPreview.importId; this.adminApi.confirmCustomers(importId).subscribe({ next: result => { this.customerImportPreview = null; this.statusMessage = `تمت الإضافة: ${result.added}، المتكرر: ${result.duplicate}.`; this.customersLoaded = false; this.loadCustomers(true); }, error: err => this.handleApiError(err) }); }
	cancelCustomerImport(): void { this.customerImportPreview = null; }
	downloadCustomersExcel(): void { this.adminApi.exportCustomers({ search: this.customerSearch.trim(), status: this.customerStatus }).subscribe({ next: blob => { const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'customers.csv'; anchor.click(); URL.revokeObjectURL(url); this.statusMessage = 'تم تصدير العملاء.'; }, error: err => this.handleApiError(err) }); }
	updateCustomerStatus(customer: Customer, status: string): void { const previous = customer.status; customer.status = status; this.adminApi.updateCustomer(customer.id, { status }).subscribe({ next: updated => customer.status = updated.status, error: err => { customer.status = previous; this.handleApiError(err); } }); }
	deleteCustomer(customer: Customer): void { this.openCustomerActionMenuId = null; this.customerPendingDeletion = customer; this.refreshView(); }
	openCustomerView(customer: Customer): void { this.openCustomerActionMenuId = null; this.customerPendingView = customer; this.refreshView(); }
	openCustomerEdit(customer: Customer): void { this.openCustomerActionMenuId = null; this.customerPendingEdit = customer; this.customerEditName = customer.name || ''; this.customerEditPhone = customer.phone || ''; this.errorMessage = ''; this.refreshView(); }
	closeCustomerEdit(): void { this.customerPendingEdit = null; this.customerEditName = ''; this.customerEditPhone = ''; this.refreshView(); }
	saveCustomerEdit(): void { const customer = this.customerPendingEdit; const name = this.customerEditName.trim(); const phone = this.customerEditPhone.trim(); if (!customer || this.isSavingCustomerEdit) return; if (!/^\d{10,15}$/.test(phone)) { this.errorMessage = 'اكتب رقم هاتف صحيح من 10 إلى 15 رقمًا.'; return; } this.isSavingCustomerEdit = true; this.adminApi.updateCustomer(customer.id, { name, phone }).pipe(finalize(() => { this.isSavingCustomerEdit = false; this.refreshView(); })).subscribe({ next: updated => { Object.assign(customer, updated); this.statusMessage = 'تم تحديث بيانات العميل.'; this.errorMessage = ''; this.closeCustomerEdit(); }, error: err => this.handleApiError(err) }); }
	closeCustomerView(): void { this.customerPendingView = null; this.refreshView(); }
	openCustomerNote(customer: Customer): void { this.openCustomerActionMenuId = null; this.customerPendingNote = customer; this.customerNoteDraft = customer.notes || ''; this.refreshView(); }
	closeCustomerNote(): void { this.customerPendingNote = null; this.customerNoteDraft = ''; this.refreshView(); }
	openCustomerReadNote(customer: Customer): void { this.openCustomerActionMenuId = null; this.customerPendingReadNote = customer; this.refreshView(); }
	closeCustomerReadNote(): void { this.customerPendingReadNote = null; this.refreshView(); }
	editCustomerNoteFromView(): void { const customer = this.customerPendingView; this.closeCustomerView(); if (customer) this.openCustomerNote(customer); }
	editCustomerNoteFromReadView(): void { const customer = this.customerPendingReadNote; this.closeCustomerReadNote(); if (customer) this.openCustomerNote(customer); }
	closeCustomerDialogs(): void { this.closeCustomerView(); this.closeCustomerNote(); this.closeCustomerReadNote(); }
	saveCustomerNote(): void { const customer = this.customerPendingNote; if (!customer || this.isSavingCustomerNote) return; this.isSavingCustomerNote = true; this.adminApi.updateCustomer(customer.id, { notes: this.customerNoteDraft.trim() }).pipe(finalize(() => { this.isSavingCustomerNote = false; this.refreshView(); })).subscribe({ next: updated => { customer.notes = updated.notes || ''; this.statusMessage = 'تم حفظ ملاحظة العميل.'; this.errorMessage = ''; this.closeCustomerNote(); }, error: err => this.handleApiError(err) }); }
	openCustomerActionMenu(customer: Customer, event?: MouseEvent): void { const shouldOpen = this.openCustomerActionMenuId !== customer.id; this.openCustomerActionMenuId = shouldOpen ? customer.id : null; const customerIndex = this.customers.indexOf(customer); if (shouldOpen) this.positionActionMenu(event?.currentTarget as HTMLElement | null, '--customer-actions-top', '--customer-actions-left', 140, 125, '.lead-actions-menu__panel--customer', () => this.findCustomerActionTrigger(customerIndex)); this.refreshView(); }
	private findCustomerActionTrigger(index: number): HTMLElement | null { if (index < 0) return null; return document.querySelectorAll<HTMLElement>('.customer-actions-menu .lead-actions-menu__trigger').item(index) || null; }
	closeCustomerActionMenu(): void { this.openCustomerActionMenuId = null; this.refreshView(); }
	closeDeleteCustomerDialog(): void { this.customerPendingDeletion = null; this.refreshView(); }
	confirmDeleteCustomer(): void { const customer = this.customerPendingDeletion; if (!customer) return; this.customerPendingDeletion = null; this.adminApi.deleteCustomer(customer.id).subscribe({ next: () => { this.customers = this.customers.filter(item => item.id !== customer.id); this.customersTotal = Math.max(0, this.customersTotal - 1); this.statusMessage = 'تم حذف العميل نهائيًا.'; this.errorMessage = ''; this.refreshView(); }, error: err => this.handleApiError(err) }); }
	searchLeads(): void { this.leadsPage = 1; this.loadLeads(true); }
	clearLeadFilters(): void { this.leadSearch = ''; this.leadSource = ''; this.leadPlatform = ''; this.leadCampaign = ''; this.leadStatus = ''; this.leadProgram = ''; this.leadDateFrom = ''; this.leadDateTo = ''; this.leads = []; this.leadsTotal = 0; this.searchLeads(); }
	downloadLeadsExcel(): void {
		if (this.leadDateFrom && this.leadDateTo && this.leadDateFrom > this.leadDateTo) { this.errorMessage = 'تاريخ البداية يجب أن يكون قبل تاريخ النهاية.'; return; }
		this.adminApi.exportLeads({ search: this.leadSearch.trim(), status: this.leadStatus, source: this.leadSource, platform: this.leadPlatform.trim(), campaign: this.leadCampaign.trim(), program: this.leadProgram, from: this.leadDateFrom, to: this.leadDateTo }).subscribe({
			next: blob => {
				const url = URL.createObjectURL(blob);
				const anchor = document.createElement('a');
				anchor.href = url;
				anchor.download = `leads-${this.leadDateFrom || 'all'}-${this.leadDateTo || 'all'}.csv`;
				anchor.click();
				URL.revokeObjectURL(url);
				this.statusMessage = 'تم تصدير النتائج المطابقة للفلاتر.';
			},
			error: err => this.handleApiError(err)
		});
	}
	changeLeadPage(delta: number): void { this.goToLeadPage(this.leadsPage + delta); }
	goToLeadPage(page: number | string): void {
		if (typeof page !== 'number') return;
		const nextPage = Math.min(Math.max(Math.trunc(page) || 1, 1), this.leadsPages);
		if (nextPage === this.leadsPage && this.leadsLoaded) return;
		this.leadsPage = nextPage;
		this.loadLeads(true);
	}
	updateLeadStatus(lead: Lead, status: string): void {
		const previousStatus = lead.status;
		if (!this.leadStatuses.includes(status) || status === previousStatus) return;
		lead.status = status;
		this.statusMessage = '';
		this.errorMessage = '';
		this.adminApi.updateLead(lead.id, { status }).subscribe({
			next: updated => { lead.status = updated.status; this.statusMessage = 'تم تحديث حالة العميل.'; this.refreshView(); },
			error: err => { lead.status = previousStatus; this.handleApiError(err); this.refreshView(); }
		});
	}
	deleteLead(lead: Lead): void {
		this.openLeadActionMenuId = null;
		this.leadPendingDeletion = lead;
		this.refreshView();
	}
	openLeadNote(lead: Lead): void {
		this.openLeadActionMenuId = null;
		this.leadPendingNote = lead;
		this.leadNoteDraft = lead.notes || '';
		this.refreshView();
	}
	closeLeadNote(): void {
		this.leadPendingNote = null;
		this.leadNoteDraft = '';
		this.refreshView();
	}
	openLeadReadNote(lead: Lead): void { this.openLeadActionMenuId = null; this.leadPendingReadNote = lead; this.refreshView(); }
	closeLeadReadNote(): void { this.leadPendingReadNote = null; this.refreshView(); }
	openLeadView(lead: Lead): void { this.openLeadActionMenuId = null; this.leadPendingView = lead; this.refreshView(); }
	closeLeadView(): void { this.leadPendingView = null; this.refreshView(); }
	toggleLeadActionMenu(lead: Lead, event?: MouseEvent): void {
		const shouldOpen = this.openLeadActionMenuId !== lead.id;
		this.openLeadActionMenuId = shouldOpen ? lead.id : null;
		const leadIndex = this.leads.indexOf(lead);
		if (shouldOpen) this.positionActionMenu(event?.currentTarget as HTMLElement | null, '--lead-actions-top', '--lead-actions-left', 140, 125, '.lead-actions-menu__panel--global', () => this.findActionTrigger(leadIndex));
		this.refreshView();
	}
	toggleWheelActionMenu(claim: WheelClaim, event?: MouseEvent): void {
		const shouldOpen = this.openWheelActionMenuId !== claim.token;
		this.openWheelActionMenuId = shouldOpen ? claim.token : null;
		const claimIndex = this.wheelClaims.indexOf(claim);
		if (shouldOpen) this.positionActionMenu(event?.currentTarget as HTMLElement | null, '--wheel-actions-top', '--wheel-actions-left', 140, 125, '.lead-actions-menu__panel--global', () => this.findActionTrigger(claimIndex));
		this.refreshView();
	}
	private findActionTrigger(index: number): HTMLElement | null {
		if (index < 0) return null;
		return document.querySelectorAll<HTMLElement>('.lead-actions-menu__trigger').item(index) || null;
	}
	private positionActionMenu(trigger: HTMLElement | null, topVariable: string, leftVariable: string, preferredWidth: number, preferredHeight: number, menuSelector: string, findCurrentTrigger?: () => HTMLElement | null): void {
		if (!trigger) return;
		const triggerRectAtClick = trigger.getBoundingClientRect();
		const applyPosition = (): void => {
			const currentTrigger = findCurrentTrigger?.() || (trigger.isConnected ? trigger : null);
			const rect = currentTrigger?.getBoundingClientRect() || triggerRectAtClick;
			const visualViewport = window.visualViewport;
			const viewportWidth = visualViewport?.width || document.documentElement.clientWidth || window.innerWidth;
			const viewportHeight = visualViewport?.height || document.documentElement.clientHeight || window.innerHeight;
			const edge = 10;
			const renderedMenu = document.querySelector(menuSelector) as HTMLElement | null;
			// Mobile browsers clip fixed descendants of the scrolling admin shell.
			// Move the open menu to the document viewport so its coordinates remain
			// tied to the clicked row instead of the shell/filter card.
			if (renderedMenu && renderedMenu.parentElement !== document.body) document.body.appendChild(renderedMenu);
			const renderedRect = renderedMenu?.getBoundingClientRect();
			const menuWidth = Math.min(renderedRect?.width || preferredWidth, Math.max(112, viewportWidth - edge * 2));
			const menuHeight = Math.min(renderedRect?.height || preferredHeight, Math.max(96, viewportHeight - edge * 2));
			// Start at the same vertical level as the row/date cell, then clamp
			// only when the row is too close to a viewport edge.
			const rawTop = rect.top;
			const rawLeft = rect.right + menuWidth + edge <= viewportWidth
				? rect.right + 6
				: rect.left - menuWidth - 6;
			const top = Math.min(Math.max(edge, rawTop), Math.max(edge, viewportHeight - menuHeight - edge));
			const left = Math.min(Math.max(edge, rawLeft), Math.max(edge, viewportWidth - menuWidth - edge));
			document.documentElement.style.setProperty(topVariable, `${top}px`);
			document.documentElement.style.setProperty(leftVariable, `${left}px`);
		};
		applyPosition();
		requestAnimationFrame(applyPosition);
		setTimeout(applyPosition, 0);
	}
	openWheelNote(claim: WheelClaim): void { this.openWheelActionMenuId = null; this.wheelPendingNote = claim; this.wheelNoteDraft = claim.notes || ''; this.refreshView(); }
	closeWheelNote(): void { this.wheelPendingNote = null; this.refreshView(); }
	openWheelReadNote(claim: WheelClaim): void { this.openWheelActionMenuId = null; this.wheelPendingReadNote = claim; this.refreshView(); }
	closeWheelReadNote(): void { this.wheelPendingReadNote = null; this.refreshView(); }
	editWheelNoteFromReadView(): void { const claim = this.wheelPendingReadNote; this.closeWheelReadNote(); if (claim) this.openWheelNote(claim); }
	openWheelView(claim: WheelClaim): void { this.openWheelActionMenuId = null; this.wheelPendingView = claim; this.refreshView(); }
	closeWheelView(): void { this.wheelPendingView = null; this.refreshView(); }
	editWheelNoteFromView(): void { const claim = this.wheelPendingView; this.closeWheelView(); if (claim) this.openWheelNote(claim); }
	saveWheelNote(): void {
		const claim = this.wheelPendingNote;
		if (!claim || this.isSavingWheelNote) return;
		this.isSavingWheelNote = true;
		this.adminApi.updateWheelClaim(claim.token, { notes: this.wheelNoteDraft.trim() }).pipe(finalize(() => { this.isSavingWheelNote = false; this.refreshView(); })).subscribe({
			next: updated => { Object.assign(claim, updated); this.statusMessage = 'تم حفظ ملاحظة نتيجة العجلة.'; this.errorMessage = ''; this.closeWheelNote(); this.refreshView(); },
			error: err => { this.handleApiError(err); this.refreshView(); }
		});
	}
	closeLeadActionMenu(): void { this.openLeadActionMenuId = null; this.refreshView(); }
	editLeadNoteFromView(): void { const lead = this.leadPendingView; this.closeLeadView(); if (lead) this.openLeadNote(lead); }
	editLeadNoteFromReadView(): void { const lead = this.leadPendingReadNote; this.closeLeadReadNote(); if (lead) this.openLeadNote(lead); }
	saveLeadNote(): void {
		const lead = this.leadPendingNote;
		if (!lead || this.isSavingLeadNote) return;
		const notes = this.leadNoteDraft.trim();
		this.isSavingLeadNote = true;
		this.adminApi.updateLead(lead.id, { notes }).pipe(finalize(() => { this.isSavingLeadNote = false; this.refreshView(); })).subscribe({
			next: updated => {
				lead.notes = updated.notes || '';
				this.statusMessage = 'تم حفظ ملاحظة العميل.';
				this.errorMessage = '';
				this.closeLeadNote();
				this.refreshView();
			},
			error: err => { this.handleApiError(err); this.refreshView(); }
		});
	}
	closeDeleteLeadDialog(): void {
		this.leadPendingDeletion = null;
		this.refreshView();
	}
	confirmDeleteLead(): void {
		const lead = this.leadPendingDeletion;
		if (!lead) return;
		this.leadPendingDeletion = null;
		this.adminApi.deleteLead(lead.id).subscribe({
			next: () => {
				this.leads = this.leads.filter(item => item.id !== lead.id);
				this.leadsTotal = Math.max(0, this.leadsTotal - 1);
				this.statusMessage = 'تم حذف التسجيل نهائيًا.';
				this.errorMessage = '';
				this.refreshView();
			},
			error: err => this.handleApiError(err)
		});
	}
	deleteWheelClaim(claim: WheelClaim): void {
		this.wheelPendingDeletion = claim;
		this.refreshView();
	}
	closeDeleteWheelDialog(): void {
		this.wheelPendingDeletion = null;
		this.refreshView();
	}
	confirmDeleteWheelClaim(): void {
		const claim = this.wheelPendingDeletion;
		if (!claim) return;
		this.wheelPendingDeletion = null;
		this.adminApi.deleteWheelClaim(claim.token).subscribe({
			next: () => {
				this.wheelClaims = this.wheelClaims.filter(item => item.token !== claim.token);
				this.statusMessage = 'تم حذف نتيجة العجلة نهائيًا.';
				this.errorMessage = '';
				this.refreshView();
			},
			error: err => this.handleApiError(err)
		});
	}
	async copyLeadWhatsapp(whatsapp: string): Promise<void> {
		if (!whatsapp) return;
		this.copiedLeadWhatsapp = whatsapp;
		this.errorMessage = '';
		this.changeDetector.detectChanges();
		try {
			if (navigator.clipboard?.writeText) {
				await navigator.clipboard.writeText(whatsapp);
			} else {
				const input = document.createElement('textarea');
				input.value = whatsapp;
				input.style.position = 'fixed';
				input.style.opacity = '0';
				document.body.appendChild(input);
				input.focus();
				input.select();
				document.execCommand('copy');
				input.remove();
			}
			window.setTimeout(() => { if (this.copiedLeadWhatsapp === whatsapp) this.copiedLeadWhatsapp = ''; }, 1600);
		} catch {
			this.copiedLeadWhatsapp = '';
			this.errorMessage = 'تعذر نسخ الرقم، حاول مرة أخرى.';
		}
	}
	openLeadWhatsapp(whatsapp: string): void {
		const digits = String(whatsapp || '').replace(/\D/g, '');
		if (!digits) return;
		const international = digits.startsWith('20') ? digits : digits.startsWith('0') ? `20${digits.slice(1)}` : `20${digits}`;
		window.open(`https://api.whatsapp.com/send?phone=${international}`, '_blank', 'noopener,noreferrer');
	}
	openLeadCall(phone: string): void {
		const digits = String(phone || '').replace(/\D/g, '');
		if (!digits) return;
		const international = digits.startsWith('20') ? digits : digits.startsWith('0') ? `20${digits.slice(1)}` : `20${digits}`;
		window.location.href = `tel:+${international}`;
	}
	loadPrograms(force = false): void { if (this.isLoadingPrograms || (this.programsLoaded && !force)) return; this.isLoadingPrograms = true; this.adminApi.listPrograms().pipe(timeout({ each: 15000 }), finalize(() => { this.isLoadingPrograms = false; this.refreshView(); })).subscribe({ next: result => { this.programs = result.data; this.programsLoaded = true; this.refreshView(); }, error: err => { this.handleApiError(err); this.refreshView(); } }); }
	editProgram(program: Program): void { this.editingProgramId = program.id; this.programDraft = { ...program, features: [...(program.features || [])] }; }
	newProgram(): void { this.editingProgramId = null; this.programDraft = { name: '', slug: '', category: '', language: 'ar', price: 0, enrollmentStatus: 'open', isActive: true }; }
	saveProgram(): void {
		const request = this.editingProgramId ? this.adminApi.updateProgram(this.editingProgramId, this.programDraft) : this.adminApi.createProgram(this.programDraft);
		request.subscribe({ next: () => { this.statusMessage = 'تم حفظ البرنامج.'; this.loadPrograms(true); this.newProgram(); }, error: err => this.handleApiError(err) });
	}
	loadWheelClaims(force = false): void {
		if (this.isLoadingWheelClaims || (this.wheelClaimsLoaded && !force)) return;
		this.isLoadingWheelClaims = true;
		this.adminApi.listWheelClaims({ search: this.wheelSearch.trim(), gift: this.wheelGift, program: this.wheelProgram, from: this.wheelDateFrom, to: this.wheelDateTo, page: this.wheelPage, limit: 20 }).pipe(timeout({ each: 15000 }), finalize(() => { this.isLoadingWheelClaims = false; this.refreshView(); })).subscribe({
			next: result => { this.wheelClaims = result.data; this.wheelTotal = result.pagination?.total ?? result.total; this.wheelPages = result.pagination?.pages || 1; this.wheelPageNumbers = this.buildPaginationItems(this.wheelPage, this.wheelPages); this.wheelClaimsLoaded = true; this.statusMessage = 'تم تحديث نتائج العجلة بنجاح.'; this.errorMessage = ''; this.refreshView(); },
			error: err => { this.handleApiError(err); this.refreshView(); }
		});
	}
	searchWheelClaims(): void { this.wheelPage = 1; this.loadWheelClaims(true); }
	goToWheelPage(page: number | string): void { if (typeof page !== 'number') return; const nextPage = Math.min(Math.max(Math.trunc(page) || 1, 1), this.wheelPages); if (nextPage === this.wheelPage && this.wheelClaimsLoaded) return; this.wheelPage = nextPage; this.loadWheelClaims(true); }
	clearWheelFilters(): void { this.wheelSearch = ''; this.wheelGift = ''; this.wheelProgram = ''; this.wheelDateFrom = ''; this.wheelDateTo = ''; this.searchWheelClaims(); }
	toggleWheelFilters(): void { this.wheelFiltersOpen = !this.wheelFiltersOpen; }
	loadFreeCodeRequests(force = false, page = this.freeCodePage): void {
		if (this.isLoadingFreeCodeRequests || (this.freeCodeRequests.length && !force && page === this.freeCodePage)) return;
		this.isLoadingFreeCodeRequests = true;
		this.freeCodePage = Math.max(page, 1);
		this.adminApi.listFreeCodeRequests(this.freeCodePage, 20, this.getFreeCodeRequestFilters()).pipe(timeout({ each: 15000 }), finalize(() => { this.isLoadingFreeCodeRequests = false; this.refreshView(); })).subscribe({
			next: result => { this.freeCodeRequests = result.data; this.freeCodeTotal = result.pagination?.total ?? result.total; this.freeCodePages = result.pagination?.pages || 1; this.freeCodePageNumbers = this.buildPaginationItems(this.freeCodePage, this.freeCodePages); this.freeCodeStatus = result.status; this.freeCodeCampaigns = result.status.campaigns || []; this.freeCodeSettingsDraft = { enabled: result.status.enabled, endsAt: result.status.endsAt ? result.status.endsAt.slice(0, 16) : '', limit: result.status.limit }; this.statusMessage = 'تم تحديث طلبات الأكواد المجانية.'; this.errorMessage = ''; this.refreshView(); },
			error: err => { this.handleApiError(err); this.refreshView(); }
		});
	}
	private getFreeCodeRequestFilters(): { search: string; program: string; from: string; to: string; campaignId: string } { return { search: this.freeCodeSearch.trim(), program: this.freeCodeProgramFilter, from: this.freeCodeDateFrom, to: this.freeCodeDateTo, campaignId: this.freeCodeCampaignFilter }; }
	get freeCodeDateRangeLabel(): string {
		if (!this.freeCodeDateFrom && !this.freeCodeDateTo) return 'اختار فترة زمنية';
		const format = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short', year: 'numeric' });
		return `${this.freeCodeDateFrom ? format(this.freeCodeDateFrom) : '—'} إلى ${this.freeCodeDateTo ? format(this.freeCodeDateTo) : '—'}`;
	}
	get freeCodeCalendarTitle(): string { return this.freeCodeCalendarMonth.toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' }); }
	getFreeCodeCalendarDays(): FreeCodeCalendarDay[] {
		const month = new Date(this.freeCodeCalendarMonth.getFullYear(), this.freeCodeCalendarMonth.getMonth(), 1);
		const firstDay = (month.getDay() + 6) % 7;
		const start = new Date(month);
		start.setDate(1 - firstDay);
		return Array.from({ length: 42 }, (_, index) => {
			const day = new Date(start);
			day.setDate(start.getDate() + index);
			return { iso: this.toDateInputValue(day), label: day.getDate(), inMonth: day.getMonth() === month.getMonth() };
		});
	}
	private toDateInputValue(value: Date): string { return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`; }
	toggleFreeCodeDateRange(): void {
		this.freeCodeDateRangeOpen = !this.freeCodeDateRangeOpen;
		if (this.freeCodeDateRangeOpen) {
			const base = this.freeCodeDateFrom || this.freeCodeDateTo;
			this.freeCodeCalendarMonth = base ? new Date(`${base}T00:00:00`) : new Date();
		}
	}
	changeFreeCodeCalendarMonth(offset: number): void { this.freeCodeCalendarMonth = new Date(this.freeCodeCalendarMonth.getFullYear(), this.freeCodeCalendarMonth.getMonth() + offset, 1); }
	selectFreeCodeDate(value: string): void {
		if (!this.freeCodeDateFrom || this.freeCodeDateTo) {
			this.freeCodeDateFrom = value;
			this.freeCodeDateTo = '';
			return;
		}
		if (value < this.freeCodeDateFrom) [this.freeCodeDateFrom, this.freeCodeDateTo] = [value, this.freeCodeDateFrom];
		else this.freeCodeDateTo = value;
		this.freeCodeDateRangeOpen = false;
		this.searchFreeCodeRequests();
	}
	isFreeCodeDateSelected(value: string): boolean { return value === this.freeCodeDateFrom || value === this.freeCodeDateTo; }
	isFreeCodeDateInRange(value: string): boolean { return Boolean(this.freeCodeDateFrom && this.freeCodeDateTo && value > this.freeCodeDateFrom && value < this.freeCodeDateTo); }
	clearFreeCodeDateRange(): void { this.freeCodeDateFrom = ''; this.freeCodeDateTo = ''; this.freeCodeDateRangeOpen = false; }
	searchFreeCodeRequests(): void {
		if (this.freeCodeDateFrom && this.freeCodeDateTo && this.freeCodeDateFrom > this.freeCodeDateTo) { this.errorMessage = 'تاريخ البداية يجب أن يكون قبل تاريخ النهاية.'; this.statusMessage = ''; return; }
		this.errorMessage = '';
		this.freeCodePage = 1;
		this.loadFreeCodeRequests(true, 1);
	}
	clearFreeCodeFilters(): void { this.freeCodeSearch = ''; this.freeCodeProgramFilter = ''; this.freeCodeCampaignFilter = ''; this.clearFreeCodeDateRange(); this.searchFreeCodeRequests(); }
	selectFreeCodeCampaign(campaignId: string): void { this.freeCodeCampaignFilter = this.freeCodeCampaignFilter === campaignId ? '' : campaignId; this.freeCodePage = 1; this.loadFreeCodeRequests(true, 1); }
	toggleFreeCodeInventory(campaignId: string): void { if (this.freeCodeInventoryCampaignId === campaignId) { this.freeCodeInventoryCampaignId = ''; this.freeCodeInventory = []; this.freeCodeInventoryStats = []; return; } this.freeCodeInventoryCampaignId = campaignId; this.adminApi.getFreeCodeInventory(campaignId).subscribe({ next: result => { this.freeCodeInventory = result.data; this.freeCodeInventoryStats = result.stats; }, error: err => this.handleApiError(err) }); }
	openFreeCodeCampaignDetails(campaign: FreeCodeCampaign): void { this.freeCodeDetailCampaign = campaign; this.freeCodeDetailInventory = []; this.freeCodeDetailStats = []; this.isLoadingFreeCodeDetail = true; this.adminApi.getFreeCodeInventory(campaign.id).pipe(finalize(() => { this.isLoadingFreeCodeDetail = false; this.refreshView(); })).subscribe({ next: result => { this.freeCodeDetailCampaign = result.campaign; this.freeCodeDetailInventory = result.data; this.freeCodeDetailStats = result.stats; this.errorMessage = ''; }, error: err => this.handleApiError(err) }); }
	closeFreeCodeCampaignDetails(): void { this.freeCodeDetailCampaign = null; this.freeCodeDetailInventory = []; this.freeCodeDetailStats = []; }
	toggleFreeCodeCampaign(campaign: FreeCodeCampaign, event: Event): void {
		const enabled = Boolean((event.target as HTMLInputElement)?.checked);
		if (!['active', 'closed'].includes(campaign.status)) return;
		this.isSavingFreeCodeSettings = true;
		this.adminApi.updateFreeCodeCampaign(campaign.id, { enabled, status: enabled ? 'active' : 'closed' }).pipe(finalize(() => { this.isSavingFreeCodeSettings = false; this.refreshView(); })).subscribe({ next: () => { this.statusMessage = enabled ? 'تم فتح الحملة والفورم.' : 'تم قفل الحملة والفورم.'; this.errorMessage = ''; this.loadFreeCodeRequests(true, 1); }, error: err => { this.handleApiError(err); this.loadFreeCodeRequests(true, 1); } });
	}
	toggleFreeCodeForm(): void {
		const campaign = this.freeCodeStatus.campaign || this.freeCodeCampaigns.find(item => item.id === this.freeCodeCampaignFilter);
		if (!campaign) { this.errorMessage = 'اختار حملة لفتح التسجيل.'; return; }
		this.isSavingFreeCodeSettings = true;
		const opening = !this.freeCodeStatus.open;
		this.adminApi.updateFreeCodeCampaign(campaign.id, { enabled: opening, status: opening ? 'active' : 'closed' }).pipe(finalize(() => { this.isSavingFreeCodeSettings = false; this.refreshView(); })).subscribe({ next: () => { this.statusMessage = opening ? 'تم فتح فورم الأكواد للحملة.' : 'تم قفل فورم الأكواد، والسجلات محفوظة.'; this.errorMessage = ''; this.loadFreeCodeRequests(true, 1); }, error: err => this.handleApiError(err) });
	}
	goToFreeCodePage(page: number | string): void { if (typeof page !== 'number') return; const nextPage = Math.min(Math.max(Math.trunc(page) || 1, 1), this.freeCodePages); if (nextPage === this.freeCodePage && this.freeCodeRequests.length) return; this.loadFreeCodeRequests(true, nextPage); }
	async exportFreeCodeRequests(): Promise<void> {
		const pageSize = 100;
		const totalPages = Math.max(Math.ceil(this.freeCodeTotal / pageSize), 1);
		const requests: FreeCodeRequest[] = [];
		for (let page = 1; page <= totalPages; page += 1) {
			const result = await firstValueFrom(this.adminApi.listFreeCodeRequests(page, pageSize, this.getFreeCodeRequestFilters()));
			requests.push(...result.data);
		}
		const rows = requests.map(request => ({
			'الاسم': request.name,
			'رقم الواتساب': request.whatsapp,
			'الكود / التسليم': request.code || 'واتساب',
			'طريقة التسليم': request.deliveryMethod === 'automatic' ? 'تلقائي' : 'واتساب',
			'نوع المعادلة': request.program,
			'الحملة': request.campaignName || 'الحملة القديمة',
			'انتهاء الحملة': request.campaignEndsAt || '',
			'حالة الحملة': request.campaignStatus || '',
		}));
		const workbook = new ExcelJS.Workbook();
		const sheet = workbook.addWorksheet('طلبات الأكواد');
		sheet.views = [{ rightToLeft: true }];
		sheet.columns = [
			{ header: 'الاسم', key: 'الاسم', width: 30 },
			{ header: 'رقم الواتساب', key: 'رقم الواتساب', width: 20 },
			{ header: 'الكود / التسليم', key: 'الكود / التسليم', width: 24 },
			{ header: 'طريقة التسليم', key: 'طريقة التسليم', width: 18 },
			{ header: 'نوع المعادلة', key: 'نوع المعادلة', width: 28 },
			{ header: 'الحملة', key: 'الحملة', width: 28 },
			{ header: 'انتهاء الحملة', key: 'انتهاء الحملة', width: 20 },
			{ header: 'حالة الحملة', key: 'حالة الحملة', width: 18 },
		];
		sheet.addRows(rows);
		sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
		sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '5B43C9' } };
		const buffer = await workbook.xlsx.writeBuffer();
		const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
		const url = URL.createObjectURL(blob);
		const anchor = document.createElement('a');
		anchor.href = url;
		anchor.download = `طلبات-الأكواد-${new Date().toISOString().slice(0, 10)}.xlsx`;
		anchor.click();
		URL.revokeObjectURL(url);
		this.statusMessage = 'تم تصدير بيانات طلبات الأكواد.';
	}
	saveFreeCodeSettings(): void {
		if (this.isSavingFreeCodeSettings) return;
		this.isSavingFreeCodeSettings = true;
		const endsAt = this.freeCodeSettingsDraft.endsAt ? new Date(this.freeCodeSettingsDraft.endsAt).toISOString() : '';
		this.adminApi.updateFreeCodeSettings({ enabled: this.freeCodeSettingsDraft.enabled, endsAt, limit: Number(this.freeCodeSettingsDraft.limit) || 0 }).pipe(finalize(() => { this.isSavingFreeCodeSettings = false; this.refreshView(); })).subscribe({ next: status => { this.freeCodeStatus = status; this.freeCodeSettingsDraft = { enabled: status.enabled, endsAt: status.endsAt ? status.endsAt.slice(0, 16) : '', limit: status.limit }; this.statusMessage = 'تم حفظ إعدادات الأكواد المجانية.'; this.errorMessage = ''; }, error: err => this.handleApiError(err) });
	}
	openFreeCodeCampaignModal(): void { this.errorMessage = ''; this.freeCodeCampaignModalOpen = true; }
	closeFreeCodeCampaignModal(): void { if (!this.isSavingFreeCodeSettings) this.freeCodeCampaignModalOpen = false; }
	onFreeCodeBranchFileSelected(program: string, event: Event): void { const input = event.target as HTMLInputElement; this.freeCodeBranchFiles[program] = input.files?.[0] || null; }
	async createFreeCodeCampaign(): Promise<void> {
		const draft = this.freeCodeCampaignDraft;
		if (!draft.endsAt) { this.errorMessage = 'اختار تاريخ انتهاء الحملة أولًا.'; return; }
		if (!draft.name.trim()) { this.errorMessage = draft.deliveryMethod === 'automatic' ? 'اكتب اسم الحملة أولًا، ثم أدخل عدد الأكواد وارفع ملف Excel لكل نوع معادلة.' : 'اكتب اسم الحملة.'; return; }
		if (draft.deliveryMethod === 'whatsapp' && !Number(draft.limit)) { this.errorMessage = 'اكتب عدد الطلبات.'; return; }
		if (draft.deliveryMethod === 'automatic') {
			for (const program of this.freeCodePrograms) {
				const file = this.freeCodeBranchFiles[program];
				if (!file) continue;
				try {
					const workbook = new ExcelJS.Workbook();
					await workbook.xlsx.load(await file.arrayBuffer());
					const sheet = workbook.worksheets[0];
					const actualCount = sheet ? sheet.rowCount - 2 : 0;
					const expectedCount = Number(this.freeCodeBranchCounts[program]) || 0;
					if (actualCount !== expectedCount) { this.errorMessage = `عدد الأكواد في ملف ${program} (${actualCount}) لا يساوي العدد المدخل (${expectedCount}). عدّل العدد أو الملف قبل إنشاء الحملة.`; return; }
				} catch { this.errorMessage = `تعذر قراءة ملف أكواد ${program}.`; return; }
			}
			const missing = this.freeCodePrograms.find(program => !this.freeCodeBranchFiles[program] || Number(this.freeCodeBranchCounts[program]) < 1);
			if (missing) { this.errorMessage = `أضف عدد الأكواد وارفع ملف فرع: ${missing}`; return; }
		}
		this.isSavingFreeCodeSettings = true;
		const endsAt = draft.endsAt ? new Date(draft.endsAt).toISOString() : '';
		this.adminApi.createFreeCodeCampaign({ name: draft.name.trim(), endsAt, limit: Number(draft.limit) || 0, enabled: draft.deliveryMethod === 'whatsapp', deliveryMethod: draft.deliveryMethod }).pipe(finalize(() => { this.isSavingFreeCodeSettings = false; this.refreshView(); })).subscribe({ next: campaign => { const files = { ...this.freeCodeBranchFiles }; const counts = { ...this.freeCodeBranchCounts }; this.freeCodeCampaignDraft = { name: '', endsAt: '', limit: 0, enabled: true, deliveryMethod: 'whatsapp', file: null }; this.freeCodeBranchFiles = {}; this.freeCodeBranchCounts = {}; this.freeCodeCampaignModalOpen = false; this.statusMessage = 'تم إنشاء الحملة.'; this.errorMessage = ''; if (draft.deliveryMethod === 'automatic') { this.isSavingFreeCodeSettings = true; this.adminApi.uploadFreeCodeInventories(campaign.id, files, counts).pipe(finalize(() => { this.isSavingFreeCodeSettings = false; this.refreshView(); })).subscribe({ next: result => { this.statusMessage = `تم رفع ${result.imported} كود للحملة. المكرر: ${result.duplicates}.`; this.loadFreeCodeRequests(true, 1); }, error: err => this.handleApiError(err) }); } else this.loadFreeCodeRequests(true, 1); }, error: err => this.handleApiError(err) });
	}
	toggleLeadsFilters(): void { this.leadsFiltersOpen = !this.leadsFiltersOpen; }
	exportWheelClaims(): void {
		if (this.wheelDateFrom && this.wheelDateTo && this.wheelDateFrom > this.wheelDateTo) { this.errorMessage = 'تاريخ البداية يجب أن يكون قبل تاريخ النهاية.'; return; }
		this.adminApi.exportWheelClaims({ search: this.wheelSearch.trim(), gift: this.wheelGift, program: this.wheelProgram, from: this.wheelDateFrom, to: this.wheelDateTo }).subscribe({
			next: blob => { const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = `wheel-claims-${this.wheelDateFrom || 'all'}-${this.wheelDateTo || 'all'}.csv`; anchor.click(); URL.revokeObjectURL(url); this.statusMessage = 'تم تصدير نتائج العجلة المطابقة للفلاتر.'; },
			error: err => this.handleApiError(err)
		});
	}

	private handleApiError(err: HttpErrorResponse): void {
		if (err.status === 401) { this.handleSessionExpired(); return; }
		this.statusMessage = '';
		this.errorMessage = err.error?.message || 'تعذر تحميل البيانات من السيرفر.';
	}

	selectPage(pageKey: CmsPageKey): void {
		this.closeSidebar();
		if (pageKey.startsWith('subscription-')) this.subscriptionMenuOpen = true;
		if (pageKey === 'batch-2027' || pageKey === 'launch-offer') this.engagementMenuOpen = true;
		const currentRoutePageKey = this.route.snapshot.paramMap.get('pageKey');
		const currentQueryView = this.route.snapshot.queryParamMap.get('view');
		// Keep the URL in sync even when the selected page is already the
		// component's default. Without this, selecting the first CMS page from
		// /admin only changed the view in memory; a refresh then returned to the
		// default data view instead of the page the user was editing.
		if (pageKey === this.selectedPageKey && currentRoutePageKey === pageKey && !currentQueryView && !this.route.snapshot.fragment) {
			this.activeView = 'cms';
			return;
		}
		this.activeView = 'cms';
		this.selectedPageKey = pageKey;
		this.loadPage(pageKey);
		this.pendingCmsNavigation = true;
		void this.router.navigate(['/admin', pageKey], { queryParams: {}, fragment: undefined, replaceUrl: true });
	}

	openEmployeeProfile(): void {
		const permission = this.auth.getPermissions().find(item => /^employee:\d+$/.test(String(item || '')));
		if (!permission) return;
		const employeeId = permission.slice('employee:'.length);
		this.closeSidebar();
		this.activeView = 'cms';
		this.selectedPageKey = 'employees';
		this.loadPage('employees');
		this.pendingCmsNavigation = true;
		void this.router.navigate(['/admin', 'employees'], { fragment: `employee-${employeeId}`, replaceUrl: true });
	}

	toggleSidebar(): void {
		this.sidebarOpen = !this.sidebarOpen;
		this.persistSidebarState();
	}
	toggleSidebarControl(): void {
		if (window.innerWidth <= 1100) {
			this.toggleSidebar();
			return;
		}
		this.toggleDesktopSidebar();
	}
	toggleDesktopSidebar(): void { this.sidebarCollapsed = !this.sidebarCollapsed; this.persistSidebarState(); this.refreshView(); }
	closeSidebar(): void { this.sidebarOpen = false; this.persistSidebarState(); }
	private restoreSidebarState(): void {
		if (typeof window === 'undefined') return;
		try {
			const saved = JSON.parse(window.localStorage.getItem(this.sidebarStateStorageKey) || 'null');
			if (typeof saved?.sidebarOpen === 'boolean') this.sidebarOpen = saved.sidebarOpen;
			if (typeof saved?.sidebarCollapsed === 'boolean') this.sidebarCollapsed = saved.sidebarCollapsed;
		} catch {
			// Ignore malformed local state and use the safe closed defaults.
		}
	}
	private persistSidebarState(): void {
		if (typeof window === 'undefined') return;
		try {
			window.localStorage.setItem(this.sidebarStateStorageKey, JSON.stringify({ sidebarOpen: this.sidebarOpen, sidebarCollapsed: this.sidebarCollapsed }));
		} catch {
			// Storage can be unavailable in private browsing; the UI still works.
		}
	}

	loadPage(pageKey: CmsPageKey): void {
		const requestId = ++this.pageLoadRequestId;
		this.statusMessage = '';
		this.errorMessage = '';
		this.isLoading = true;
		this.currentContent = null;

		const schoolsFallback = pageKey === 'schools'
			? { visible: true, title: 'المدارس والمعاهد', items: DEFAULT_SCHOOLS.map((item, index) => ({ ...item, id: item.id ?? index + 1 })) }
			: undefined;
		const employeesFallback = pageKey === 'employees' ? structuredClone(cmsPageDefaults.employees) : undefined;
		const pageFallback = cmsPageDefaults[pageKey] === undefined ? undefined : structuredClone(cmsPageDefaults[pageKey]);
		const fallback = (employeesFallback || schoolsFallback || pageFallback) as any;
		this.contentService.loadPageState(pageKey, fallback, { emitFallback: fallback !== undefined }).pipe(timeout({ each: 15000 }), finalize(() => {
			if (requestId === this.pageLoadRequestId) this.isLoading = false;
			this.refreshView();
		})).subscribe({
				next: content => {
					if (requestId !== this.pageLoadRequestId) return;
					this.currentContent = content;
					this.refreshView();
			},
			error: (error: { status?: number }) => {
				this.errorMessage = error.status === 401 ? 'انتهت جلسة الدخول. سجّل الدخول مرة أخرى لعرض البيانات.' : 'تعذر تحميل بيانات الصفحة. أعد المحاولة بعد التأكد من اتصال السيرفر.';
				this.refreshView();
			}
		});
	}

	refreshSummaries(): void {
		this.contentService.listPages().subscribe({
			next: summaries => {
				this.pageSummaries = summaries.reduce<Record<string, { hasContent: boolean; updatedAt?: string }>>((acc, item) => {
					acc[item.key] = { hasContent: item.hasContent, updatedAt: item.updatedAt };
					return acc;
				}, {});
			},
			error: () => { this.pageSummaries = {}; }
		});
	}

	save(): void {
		if (!this.currentContent || this.isLoading || this.isSaving) return;
		this.errorMessage = '';
		this.statusMessage = '';
		this.isSaving = true;

		this.contentService.savePageState(this.selectedPageKey, this.currentContent).pipe(finalize(() => {
			this.isSaving = false;
			this.refreshView();
		})).subscribe({
			next: saved => {
					this.currentContent = saved;
					this.statusMessage = 'تم الحفظ على السيرفر بنجاح ✓';
				this.refreshSummaries();
			},
			error: (err: HttpErrorResponse) => {
				if (err.status === 401) {
					this.handleSessionExpired();
					return;
				}
				const errorName = (err as unknown as { name?: string }).name;
				this.errorMessage = err.error?.message || (errorName === 'TimeoutError' ? 'انتهت مهلة الحفظ. تأكد من اتصال السيرفر.' : 'فشل حفظ التعديلات على السيرفر.');
			}
		});
	}

	private handleSessionExpired(): void {
		this.auth.logout();
		this.errorMessage = 'انتهت الجلسة. جاري التحويل لتسجيل الدخول...';
		setTimeout(() => void this.router.navigateByUrl('/admin/login'), 1500);
	}

	logout(): void {
		this.auth.logout();
		void this.router.navigateByUrl('/admin/login');
	}

	formatUpdatedAt(value?: string): string {
		if (!value) return 'لم يتم الحفظ بعد';
		return new Date(value).toLocaleString('ar-EG');
	}

	formatLeadStatus(status?: string): string {
		return this.leadStatusLabels[status || ''] || status || 'غير محدد';
	}

	formatLeadSource(source?: string): string {
		return source === 'عجلة الحظ' ? 'العجلة' : source || 'غير محدد';
	}

	formatAttributionPlatform(platform?: string): string { return platform || 'غير محددة'; }

	openPreview(): void {
		const route = this.selectedPageRoute || '/';
		window.open(route, '_blank', 'noopener,noreferrer');
	}

	isSelected(pageKey: CmsPageKey): boolean {
		return this.selectedPageKey === pageKey;
	}

	getCurrentSummary(): { hasContent: boolean; updatedAt?: string } | null {
		return this.pageSummaries[this.selectedPageKey] || null;
	}

	get selectedPageTitle(): string {
		return this.pageOptions.find(page => page.key === this.selectedPageKey)?.title || '';
	}

	get selectedPageRoute(): string {
		return this.pageOptions.find(page => page.key === this.selectedPageKey)?.route || '';
	}
	get studentTransferMaxForAdmin(): string { const now = new Date(); const pad = (value: number) => String(value).padStart(2, '0'); return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`; }
	loadSubscriptionRequests(force = false): void { if (this.isLoadingSubscriptionRequests && !force) return; this.isLoadingSubscriptionRequests = true; this.adminApi.listSubscriptionRequests({ page: this.subscriptionPage, limit: 20, search: this.subscriptionSearch, status: this.subscriptionStatus, program: this.subscriptionProgram, supervisor: this.subscriptionSupervisor, campaignId: this.subscriptionCampaignFilter, groupType: this.subscriptionGroupType }).pipe(finalize(() => { this.isLoadingSubscriptionRequests = false; this.refreshView(); })).subscribe({ next: result => { const incomingGroupTypes = result.data.map(item => String(item.groupType || '').trim()).filter(Boolean); this.subscriptionKnownGroupTypes = Array.from(new Map([...this.subscriptionKnownGroupTypes, ...incomingGroupTypes].map(value => [value.toLocaleLowerCase('en-US'), value])).values()); this.subscriptionRequests = result.data; this.subscriptionTotal = result.total; this.subscriptionPages = result.pagination.pages || 1; this.subscriptionPageNumbers = this.buildPaginationItems(this.subscriptionPage, this.subscriptionPages); this.subscriptionCampaigns = result.campaigns || []; this.refreshView(); }, error: err => this.handleApiError(err) }); }
	exportSubscriptionRequests(): void { this.adminApi.exportSubscriptionRequests({ search: this.subscriptionSearch, status: this.subscriptionStatus, program: this.subscriptionProgram, supervisor: this.subscriptionSupervisor, campaignId: this.subscriptionCampaignFilter, groupType: this.subscriptionGroupType }).subscribe({ next: blob => { if (!blob || blob.size === 0) { this.errorMessage = 'لم يتم إنشاء ملف Excel.'; return; } const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = `subscription-requests-${this.subscriptionCampaignFilter || 'all'}.xlsx`; anchor.style.display = 'none'; document.body.appendChild(anchor); anchor.click(); anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); this.statusMessage = 'تم تصدير كل الطلبات والصور داخل ملف Excel.'; this.errorMessage = ''; }, error: err => this.handleApiError(err) }); }
	searchSubscriptionRequests(): void { this.subscriptionPage = 1; this.loadSubscriptionRequests(true); }
	goToSubscriptionPage(page: number | string): void { if (typeof page !== 'number') return; const nextPage = Math.min(Math.max(Math.trunc(page) || 1, 1), this.subscriptionPages); if (nextPage === this.subscriptionPage && this.subscriptionRequests.length) return; this.subscriptionPage = nextPage; this.loadSubscriptionRequests(true); }
	scheduleSubscriptionSearch(): void { if (this.subscriptionSearchTimer) clearTimeout(this.subscriptionSearchTimer); this.subscriptionSearchTimer = setTimeout(() => { this.subscriptionSearchTimer = undefined; this.searchSubscriptionRequests(); }, 250); }
	resetSubscriptionFilters(): void { if (this.subscriptionSearchTimer) clearTimeout(this.subscriptionSearchTimer); this.subscriptionSearchTimer = undefined; this.subscriptionSearch = ''; this.subscriptionStatus = ''; this.subscriptionProgram = ''; this.subscriptionSupervisor = ''; this.subscriptionCampaignFilter = ''; this.subscriptionGroupType = ''; this.searchSubscriptionRequests(); }
	onSubscriptionProgramChange(): void { if (this.subscriptionSupervisor && !this.subscriptionSupervisorOptions.includes(this.subscriptionSupervisor)) this.subscriptionSupervisor = ''; this.searchSubscriptionRequests(); }
	setSubscriptionView(view: 'subscription-requests' | 'subscription-codes' | 'subscription-renewal-analysis'): void { this.closeActionMenus(); this.activeView = view; this.closeSidebar(); void this.router.navigate(['/admin'], { queryParams: { view }, replaceUrl: true }); if (view === 'subscription-requests') this.loadSubscriptionRequests(); else if (view === 'subscription-codes') this.loadSubscriptionCampaigns(); else this.loadSubscriptionRenewalCampaigns(); }
	loadSubscriptionCampaigns(): void { this.subscriptionCampaignDetailId = this.route.snapshot.queryParamMap.get('campaignId') || ''; this.adminApi.listSubscriptionCampaigns().subscribe({ next: result => { this.subscriptionCampaigns = result.data; this.subscriptionCampaignPage = Math.min(this.subscriptionCampaignPage, this.subscriptionCampaignPages); this.subscriptionCampaign = (this.subscriptionCampaignDetailId ? result.data.find(item => item.id === this.subscriptionCampaignDetailId) : null) || result.data.find(item => item.enabled && item.status === 'active') || result.data[0] || null; if (this.subscriptionCampaign) this.loadSubscriptionInventory(this.subscriptionCampaign.id); this.refreshView(); }, error: err => this.handleApiError(err) }); }
	loadSubscriptionRenewalCampaigns(): void { this.isLoadingSubscriptionRenewalAnalysis = true; this.adminApi.listSubscriptionCampaigns().pipe(finalize(() => { this.isLoadingSubscriptionRenewalAnalysis = false; this.refreshView(); })).subscribe({ next: result => { this.subscriptionCampaigns = result.data; const ordered = [...result.data].sort((a,b) => String(a.createdAt).localeCompare(String(b.createdAt))); this.subscriptionRenewalPreviousCampaigns = this.subscriptionRenewalPreviousCampaigns.length ? this.subscriptionRenewalPreviousCampaigns.slice(0, 1) : ordered.slice(0, -1).at(-1)?.id ? [ordered.slice(0, -1).at(-1)!.id] : []; this.subscriptionRenewalCurrentCampaign = this.subscriptionRenewalCurrentCampaign || ordered.at(-1)?.id || ''; if (this.subscriptionRenewalPreviousCampaigns.length && this.subscriptionRenewalCurrentCampaign && !this.subscriptionRenewalPreviousCampaigns.includes(this.subscriptionRenewalCurrentCampaign)) this.loadSubscriptionRenewalAnalysis(); }, error: err => this.handleApiError(err) }); }
	setSubscriptionRenewalPreviousCampaign(campaignId: string): void { this.subscriptionRenewalPreviousCampaigns = campaignId ? [campaignId] : []; }
	toggleSubscriptionRenewalPreviousCampaign(campaignId: string): void { this.subscriptionRenewalPreviousCampaigns = this.subscriptionRenewalPreviousCampaigns.includes(campaignId) ? this.subscriptionRenewalPreviousCampaigns.filter(id => id !== campaignId) : [...this.subscriptionRenewalPreviousCampaigns, campaignId]; }
	isSubscriptionRenewalPreviousSelected(campaignId: string): boolean { return this.subscriptionRenewalPreviousCampaigns.includes(campaignId); }
	toggleSubscriptionRenewalCampaignDropdown(): void { this.isSubscriptionRenewalCampaignDropdownOpen = !this.isSubscriptionRenewalCampaignDropdownOpen; }
	clearSubscriptionRenewalPreviousCampaigns(): void { this.subscriptionRenewalPreviousCampaigns = []; }
	subscriptionRenewalPreviousCampaignLabel(): string { const count = this.subscriptionRenewalPreviousCampaigns.filter(id => id !== this.subscriptionRenewalCurrentCampaign).length; return count ? `تم اختيار ${count} حملة سابقة` : 'اختار حملة أو أكثر'; }
	loadSubscriptionRenewalAnalysis(): void { const previousIds = this.subscriptionRenewalPreviousCampaigns.filter(id => id !== this.subscriptionRenewalCurrentCampaign); this.subscriptionRenewalPreviousCampaigns = previousIds; if (!previousIds.length || !this.subscriptionRenewalCurrentCampaign) { this.errorMessage = 'اختار حملة جديدة وحملة أو أكثر سابقة مختلفة عنها.'; return; } this.isLoadingSubscriptionRenewalAnalysis = true; this.adminApi.getSubscriptionRenewalAnalysis(previousIds, this.subscriptionRenewalCurrentCampaign, this.subscriptionRenewalProgram).pipe(finalize(() => { this.isLoadingSubscriptionRenewalAnalysis = false; this.refreshView(); })).subscribe({ next: result => { this.subscriptionRenewalAnalysis = result; this.subscriptionRenewalPage = 1; this.selectedSubscriptionRenewalRow = null; this.errorMessage = ''; }, error: err => this.handleApiError(err) }); }
	get visibleSubscriptionRenewalRows(): SubscriptionRenewalRow[] { const rows = this.subscriptionRenewalAnalysis?.data || []; return this.subscriptionRenewalStatusFilter === 'all' ? rows : rows.filter(row => row.renewalStatus === this.subscriptionRenewalStatusFilter); }
	get subscriptionRenewalPages(): number { return Math.max(Math.ceil(this.visibleSubscriptionRenewalRows.length / this.subscriptionRenewalPageSize), 1); }
	get subscriptionRenewalPageNumbers(): PaginationItem[] { return this.buildPaginationItems(this.subscriptionRenewalPage, this.subscriptionRenewalPages); }
	get pagedSubscriptionRenewalRows(): SubscriptionRenewalRow[] { const page = Math.min(this.subscriptionRenewalPage, this.subscriptionRenewalPages); const start = (page - 1) * this.subscriptionRenewalPageSize; return this.visibleSubscriptionRenewalRows.slice(start, start + this.subscriptionRenewalPageSize); }
	get subscriptionRenewalPageEnd(): number { return Math.min(this.subscriptionRenewalPage * this.subscriptionRenewalPageSize, this.visibleSubscriptionRenewalRows.length); }
	resetSubscriptionRenewalPage(): void { this.subscriptionRenewalPage = 1; }
	setSubscriptionRenewalPage(page: number | string): void { if (typeof page !== 'number') return; this.subscriptionRenewalPage = Math.min(Math.max(Math.trunc(page) || 1, 1), this.subscriptionRenewalPages); }
	selectSubscriptionRenewalRow(row: SubscriptionRenewalRow): void { this.selectedSubscriptionRenewalRow = row; this.isSubscriptionRenewalStudentModalOpen = true; this.subscriptionRenewalEditStatus = row.renewalStatus; this.subscriptionRenewalEditScore = Math.round(row.matchScore * 100); }
	openSubscriptionRenewalOverride(row: SubscriptionRenewalRow): void { this.selectedSubscriptionRenewalRow = row; this.isSubscriptionRenewalStudentModalOpen = false; this.subscriptionRenewalEditStatus = row.renewalStatus; this.subscriptionRenewalEditScore = Math.round(row.matchScore * 100); }
	closeSubscriptionRenewalStudent(): void { this.selectedSubscriptionRenewalRow = null; this.isSubscriptionRenewalStudentModalOpen = false; }
	saveSubscriptionRenewalOverride(): void { const row = this.selectedSubscriptionRenewalRow; if (!row || !this.subscriptionRenewalCurrentCampaign || this.isSavingSubscriptionRenewalOverride) return; const score = Math.min(100, Math.max(0, Number(this.subscriptionRenewalEditScore) || 0)) / 100; this.isSavingSubscriptionRenewalOverride = true; this.adminApi.updateSubscriptionRenewalOverride(row.previous.requestId, this.subscriptionRenewalCurrentCampaign, this.subscriptionRenewalEditStatus, score).pipe(finalize(() => { this.isSavingSubscriptionRenewalOverride = false; this.refreshView(); })).subscribe({ next: result => { row.matchScore = result.score; row.renewalStatus = result.status as SubscriptionRenewalRow['renewalStatus']; row.renewalLabel = row.renewalStatus === 'renewed_confirmed' ? 'تم التجديد — مؤكد' : row.renewalStatus === 'renewed_likely' ? 'تم التجديد — مرجح' : 'لم يجدد'; row.manualOverride = true; this.statusMessage = 'تم حفظ تعديل المطابقة.'; this.closeSubscriptionRenewalStudent(); this.refreshView(); }, error: err => this.handleApiError(err) }); }
	async exportSubscriptionRenewalAnalysis(): Promise<void> { const rows = this.visibleSubscriptionRenewalRows; if (!rows.length) { this.errorMessage = 'لا توجد نتائج لتصديرها.'; return; } const workbook = new ExcelJS.Workbook(); const sheet = workbook.addWorksheet('تحليل عدم التجديد'); sheet.views = [{ rightToLeft: true }]; sheet.columns = [{ header: 'اسم الطالب', key: 'name', width: 28 }, { header: 'واتساب', key: 'whatsapp', width: 18 }, { header: 'المدرسة', key: 'school', width: 24 }, { header: 'المعادلة', key: 'program', width: 28 }, { header: 'الحالة', key: 'status', width: 28 }, { header: 'درجة المطابقة', key: 'score', width: 16 }, { header: 'سبب المطابقة', key: 'reasons', width: 48 }, { header: 'الحملات السابقة', key: 'history', width: 60 }]; sheet.addRows(rows.map(row => ({ name: row.previous.name, whatsapp: row.previous.whatsapp, school: row.previous.school, program: row.previous.program, status: row.renewalLabel, score: `${Math.round(row.matchScore * 100)}%`, reasons: row.matchReasons.join(' · ') || 'لم يظهر تطابق قوي', history: row.history.map(item => `${item.monthLabel || item.campaignName || 'حملة'} — ${item.program}`).join(' | ') }))); sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }; sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '5B43C9' } }; const buffer = await workbook.xlsx.writeBuffer(); const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); const anchor = document.createElement('a'); anchor.href = url; anchor.download = `تحليل-عدم-التجديد-${new Date().toISOString().slice(0, 10)}.xlsx`; anchor.click(); URL.revokeObjectURL(url); }
	get pagedSubscriptionCampaigns(): SubscriptionCampaign[] { const start = (this.subscriptionCampaignPage - 1) * this.subscriptionCampaignPageSize; return this.subscriptionCampaigns.slice(start, start + this.subscriptionCampaignPageSize); }
	get subscriptionCampaignPages(): number { return Math.max(1, Math.ceil(this.subscriptionCampaigns.length / this.subscriptionCampaignPageSize)); }
	get subscriptionCampaignPageNumbers(): PaginationItem[] { return this.buildPaginationItems(this.subscriptionCampaignPage, this.subscriptionCampaignPages); }
	setSubscriptionCampaignPage(page: number): void { this.subscriptionCampaignPage = Math.min(Math.max(page, 1), this.subscriptionCampaignPages); }
	loadSubscriptionInventory(id: string): void { this.subscriptionCampaign = this.subscriptionCampaigns.find(item => item.id === id) || this.subscriptionCampaign; this.adminApi.getSubscriptionInventory(id).subscribe({ next: result => { this.subscriptionInventoryStats = result.stats || []; this.subscriptionInventoryAmountSummary = result.amountSummary || []; this.subscriptionInventory = result.data || []; this.subscriptionInventoryPage = 1; this.refreshView(); }, error: err => this.handleApiError(err) }); }
	get filteredSubscriptionInventory() {
		const search = this.subscriptionInventorySearch.trim().toLowerCase();
		return this.subscriptionInventory.filter(item => {
			const matchesSearch = !search || [item.code, item.referenceCode, item.studentName, item.studentWhatsapp, item.studentTelegram].some(value => String(value || '').toLowerCase().includes(search));
			const matchesStatus = !this.subscriptionInventoryStatus || item.status === this.subscriptionInventoryStatus;
			const matchesProgram = !this.subscriptionInventoryProgram || item.program === this.subscriptionInventoryProgram;
			const matchesGroupType = !this.subscriptionInventoryGroupType || item.groupType === this.subscriptionInventoryGroupType;
			return matchesSearch && matchesStatus && matchesProgram && matchesGroupType;
		});
	}
	get subscriptionInventoryPrograms(): string[] { return Array.from(new Set(this.subscriptionInventory.map(item => item.program).filter(Boolean))); }
	get subscriptionInventoryGroupTypes(): string[] { return Array.from(new Set(this.subscriptionInventory.map(item => item.groupType).filter(Boolean))) as string[]; }
	get subscriptionInventoryStatsWithAmounts() { return this.subscriptionInventoryStats.map(stat => ({ ...stat, collectedAmount: this.subscriptionInventoryAmountSummary.find(item => item.program === stat.program)?.totalAmount || 0 })); }
	get subscriptionInventoryPages(): number { return Math.max(1, Math.ceil(this.filteredSubscriptionInventory.length / this.subscriptionInventoryPageSize)); }
	get subscriptionInventoryPageNumbers(): PaginationItem[] { return this.buildPaginationItems(this.subscriptionInventoryPage, this.subscriptionInventoryPages); }
	get pagedSubscriptionInventory() { const start = (this.subscriptionInventoryPage - 1) * this.subscriptionInventoryPageSize; return this.filteredSubscriptionInventory.slice(start, start + this.subscriptionInventoryPageSize); }
	resetSubscriptionInventoryPage(): void { this.subscriptionInventoryPage = 1; }
	setSubscriptionInventoryPage(page: number): void { this.subscriptionInventoryPage = Math.min(Math.max(page, 1), this.subscriptionInventoryPages); }
	resetSubscriptionInventoryFilters(): void { this.subscriptionInventorySearch = ''; this.subscriptionInventoryStatus = ''; this.subscriptionInventoryProgram = ''; this.subscriptionInventoryGroupType = ''; this.subscriptionInventoryPage = 1; }
	exportSubscriptionInventory(): void { if (!this.subscriptionCampaignDetailId) return; this.adminApi.exportSubscriptionInventory(this.subscriptionCampaignDetailId).subscribe({ next: blob => { if (!blob || blob.size === 0) { this.errorMessage = 'لم يتم إنشاء ملف Excel.'; return; } const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = `subscription-campaign-${this.subscriptionCampaignDetailId}-inventory.xlsx`; anchor.style.display = 'none'; document.body.appendChild(anchor); anchor.click(); anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); this.statusMessage = 'تم تصدير كل بيانات أكواد الحملة.'; this.errorMessage = ''; }, error: err => this.handleApiError(err) }); }
	openSubscriptionCampaignModal(): void { this.errorMessage = ''; this.statusMessage = ''; this.subscriptionCampaignModalSubmitted = false; this.subscriptionCampaignModalOpen = true; }
	closeSubscriptionCampaignModal(): void { if (!this.isSavingSubscription) this.subscriptionCampaignModalOpen = false; }
	normalizeSubscriptionProgram(value: unknown): string { return String(value ?? '').trim().toLowerCase().replace(/[\s\-_]+/g, '').replace(/إنجليزي/g, 'لغات').replace(/انجليزي/g, 'لغات'); }
	private subscriptionCellText(value: unknown): string { const raw = (value as any)?.text ?? (value as any)?.result ?? value ?? ''; return String(raw).trim(); }
	isSubscriptionFileValid(key: string): boolean { return this.subscriptionFileValidation[key]?.startsWith('تم التحقق') === true; }
	async onSubscriptionFileSelected(index: number, event: Event): Promise<void> {
		const file = (event.target as HTMLInputElement).files?.[0];
		const key = `file_${index}`;
		const expectedProgram = this.freeCodePrograms[index];
		if (!file) { delete this.subscriptionFiles[key]; this.subscriptionFileValidation[key] = 'اختار ملف Excel.'; return; }
		delete this.subscriptionFiles[key];
		this.subscriptionFileValidation[key] = '';
		try {
			const workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(await file.arrayBuffer());
			const sheet = workbook.worksheets[0];
			if (!sheet) throw new Error('ملف Excel غير صالح.');
			let headerRow = 0; let codeColumn = 2; let programColumn = 3;
			for (let rowNumber = 1; rowNumber <= Math.min(sheet.rowCount, 10); rowNumber += 1) {
				const values = sheet.getRow(rowNumber).values as unknown[];
				const headers = values.map(value => this.subscriptionCellText(value).toLowerCase());
				const foundCode = headers.findIndex(value => { const header = String(value ?? ''); return header === 'code' || header.includes('كود'); });
				const foundProgram = headers.findIndex(value => { const header = String(value ?? ''); return header.includes('معادلة') || header.includes('program'); });
				if (foundCode >= 0) { headerRow = rowNumber; codeColumn = foundCode || 1; programColumn = foundProgram >= 0 ? foundProgram || 1 : 3; break; }
			}
			if (!headerRow) throw new Error('لم أجد صف العناوين. يجب أن يحتوي الشيت على عمود Code ونوع المعادلة.');
			const codes: string[] = []; const programValues: string[] = [];
			sheet.eachRow((row, rowNumber) => { if (rowNumber <= headerRow) return; const code = this.subscriptionCellText(row.getCell(codeColumn).value); if (code) { codes.push(code); const program = this.subscriptionCellText(row.getCell(programColumn).value); if (program) programValues.push(program); } });
			const expectedCount = Number(this.subscriptionCodeCounts[expectedProgram]) || 0;
			if (!expectedCount) throw new Error(`اكتب عدد أكواد ${expectedProgram} أولًا.`);
			if (codes.length !== expectedCount) throw new Error(`عدد الأكواد داخل الشيت ${codes.length} وليس ${expectedCount}.`);
			const mismatched = programValues.find(value => this.normalizeSubscriptionProgram(value) !== this.normalizeSubscriptionProgram(expectedProgram));
			if (mismatched) throw new Error(`نوع المعادلة داخل الشيت (${mismatched}) لا يطابق ${expectedProgram}.`);
			this.subscriptionFiles[key] = file;
			this.subscriptionFileValidation[key] = `تم التحقق: ${codes.length} كود ونوع المعادلة مطابق.`;
		} catch (error) { this.subscriptionFileValidation[key] = `تعذر قراءة الشيت: ${error instanceof Error ? error.message : 'صيغة الملف غير صحيحة.'}`; }
		this.refreshView();
	}
	createSubscriptionCampaign(): void {
		if (this.isSavingSubscription) return;
		this.subscriptionCampaignModalSubmitted = true;
		const draft = { ...this.subscriptionCampaignDraft };
		if (!draft.name.trim() || !draft.monthLabel.trim()) { this.errorMessage = 'اكتب اسم الحملة واسم الشهر.'; return; }
		const missing = this.freeCodePrograms.find(program => !Number(this.subscriptionCodeCounts[program]) || !this.subscriptionFiles[`file_${this.freeCodePrograms.indexOf(program)}`] || !this.subscriptionFileValidation[`file_${this.freeCodePrograms.indexOf(program)}`]?.startsWith('تم التحقق'));
		if (missing) { this.errorMessage = `راجع عدد الأكواد وملف ${missing} قبل إنشاء الحملة.`; return; }
		const files = { ...this.subscriptionFiles };
		const counts = { ...this.subscriptionCodeCounts };
		this.isSavingSubscription = true;
		this.adminApi.createSubscriptionCampaign(draft).subscribe({
			next: campaign => {
				this.subscriptionCampaign = campaign;
				this.adminApi.uploadSubscriptionCodes(campaign.id, files, counts).subscribe({
					next: result => {
						this.isSavingSubscription = false;
						this.subscriptionCampaignDraft = { name: '', monthLabel: '' };
						this.subscriptionCodeCounts = {};
						this.subscriptionFiles = {};
						this.subscriptionFileValidation = {};
						this.subscriptionCampaignModalOpen = false;
						this.statusMessage = `تم إنشاء الحملة ورفع ${result.imported || result.inserted?.length || 0} كود بنجاح.`;
						this.errorMessage = '';
						this.loadSubscriptionCampaigns();
					},
					error: err => { this.isSavingSubscription = false; this.adminApi.deleteSubscriptionCampaign(campaign.id).subscribe({ error: () => undefined }); this.handleApiError(err); this.refreshView(); }
				});
			},
			error: err => { this.isSavingSubscription = false; this.handleApiError(err); this.refreshView(); }
		});
	}
	uploadSubscriptionCodes(): void { if (!this.subscriptionCampaign) { this.errorMessage = 'اختار حملة أولًا.'; return; } const missing = this.freeCodePrograms.find(program => !this.subscriptionCodeCounts[program] || !this.subscriptionFiles[`file_${this.freeCodePrograms.indexOf(program)}`] || this.subscriptionFileValidation[`file_${this.freeCodePrograms.indexOf(program)}`]?.startsWith('تم التحقق') === false); if (missing) { this.errorMessage = `راجع عدد الأكواد وملف ${missing}.`; return; } if (Object.keys(this.subscriptionFiles).length !== 4) { this.errorMessage = 'ارفع ملف Excel لكل نوع معادلة.'; return; } this.isSavingSubscription = true; this.adminApi.uploadSubscriptionCodes(this.subscriptionCampaign.id, this.subscriptionFiles, this.subscriptionCodeCounts).pipe(finalize(() => { this.isSavingSubscription = false; })).subscribe({ next: result => { this.subscriptionFiles = {}; this.subscriptionFileValidation = {}; this.subscriptionInventoryStats = result.stats || []; this.statusMessage = `تم رفع ${result.imported || result.inserted?.length || 0} كود. المكرر: ${result.duplicates || result.duplicates?.length || 0}.`; this.loadSubscriptionInventory(this.subscriptionCampaign!.id); }, error: err => this.handleApiError(err) }); }
	openSubscriptionCampaignDetails(campaign: SubscriptionCampaign): void { window.open(`${window.location.origin}/admin?view=subscription-codes&campaignId=${encodeURIComponent(campaign.id)}`, '_blank', 'noopener,noreferrer'); }
	toggleSubscriptionCampaign(campaign: SubscriptionCampaign): void {
		if (this.subscriptionCampaignUpdatingId === campaign.id) return;
		const nextEnabled = !(campaign.enabled && campaign.status === 'active');
		this.subscriptionCampaignUpdatingId = campaign.id;
		this.adminApi.updateSubscriptionCampaign(campaign.id, { enabled: nextEnabled, status: nextEnabled ? 'active' : 'closed' }).pipe(finalize(() => { this.subscriptionCampaignUpdatingId = ''; this.refreshView(); })).subscribe({
			next: updated => { Object.assign(campaign, updated); this.subscriptionCampaign = this.subscriptionCampaign?.id === updated.id ? updated : this.subscriptionCampaign; this.statusMessage = nextEnabled ? 'تم تفعيل الحملة وإغلاق أي حملة أخرى نشطة.' : 'تم إيقاف الحملة.'; this.errorMessage = ''; this.loadSubscriptionCampaigns(); },
			error: err => this.handleApiError(err)
		});
	}
	closeSubscriptionCampaignDetails(): void { void this.router.navigate(['/admin'], { queryParams: { view: 'subscription-codes' }, replaceUrl: true }); }
	toggleSubscriptionActionMenu(item: SubscriptionRequest, event?: MouseEvent): void {
		const shouldOpen = this.openSubscriptionActionMenuId !== item.id;
		this.openSubscriptionActionMenuId = shouldOpen ? item.id : null;
		if (shouldOpen) {
			const trigger = event?.currentTarget as HTMLElement | null;
			const rowIndex = this.subscriptionRequests.indexOf(item);
			this.positionActionMenu(trigger, '--subscription-actions-top', '--subscription-actions-left', 160, 145, '.subscription-actions-menu__panel', () => document.querySelectorAll<HTMLElement>('.subscription-actions-menu__trigger').item(rowIndex));
		}
		this.refreshView();
	}
	closeSubscriptionActionMenu(): void { this.openSubscriptionActionMenuId = null; this.refreshView(); }
	private toSubscriptionDateTimeLocal(value: string | null | undefined): string {
		const raw = String(value || '').trim();
		if (!raw) return '';
		const localMatch = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(raw);
		if (localMatch) return `${localMatch[1]}T${localMatch[2]}`;
		const date = new Date(raw);
		if (Number.isNaN(date.getTime())) return '';
		const pad = (part: number) => String(part).padStart(2, '0');
		return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
	}
	openSubscriptionEdit(item: SubscriptionRequest): void {
		this.closeSubscriptionActionMenu();
		this.subscriptionEditPreviousOverflow = document.body.style.overflow;
		document.body.style.overflow = 'hidden';
		this.subscriptionPendingEdit = item;
		this.subscriptionEditDraft = {
			program: item.program || '',
			name: item.name || '',
			whatsapp: item.whatsapp || '',
			telegram: item.telegram || '',
			supervisor: item.supervisor || '',
			groupType: item.groupType || '',
			paymentRecipient: item.paymentRecipient || '',
			transferFrom: item.transferFrom || '',
			transferAt: this.toSubscriptionDateTimeLocal(item.transferAt),
			school: item.school || ''
		};
		this.errorMessage = '';
		this.subscriptionEditValidationError = '';
		this.subscriptionEditPhoneTouched = { whatsapp: false, telegram: false, paymentRecipient: false, transferFrom: false };
	}
	subscriptionEditPhoneError(value: string, label: string): string {
		const field = label === 'رقم واتساب' ? 'whatsapp' : label === 'رقم تليجرام' ? 'telegram' : label === 'رقم التحويل إليه' ? 'paymentRecipient' : 'transferFrom';
		if (!this.subscriptionEditPhoneTouched[field]) return '';
		const normalized = String(value || '').trim();
		if (!normalized) return `${label} مطلوب.`;
		return /^01\d{9}$/.test(normalized) ? '' : `${label} يجب أن يكون رقمًا مصريًا صحيحًا من 11 رقمًا يبدأ بـ 01.`;
	}
	subscriptionEditPhoneFieldError(field: 'whatsapp' | 'telegram' | 'paymentRecipient' | 'transferFrom', value: string, label: string): string {
		return this.subscriptionEditPhoneTouched[field] ? this.subscriptionEditPhoneError(value, label) : '';
	}
	onSubscriptionEditPhoneChange(field: 'whatsapp' | 'telegram' | 'paymentRecipient' | 'transferFrom'): void {
		this.subscriptionEditPhoneTouched[field] = true;
		this.subscriptionEditValidationError = '';
	}
	onSubscriptionEditProgramChange(): void {
		if (!this.subscriptionEditSupervisorOptions.includes(this.subscriptionEditDraft.supervisor)) this.subscriptionEditDraft.supervisor = '';
	}
	openSubscriptionDelete(item: SubscriptionRequest): void { this.closeSubscriptionActionMenu(); this.subscriptionPendingDelete = item; this.subscriptionEditPreviousOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden'; this.refreshView(); }
	closeSubscriptionDelete(): void { this.subscriptionPendingDelete = null; document.body.style.overflow = this.subscriptionEditPreviousOverflow; this.refreshView(); }
	deleteSubscriptionRequest(): void { const item = this.subscriptionPendingDelete; if (!item || this.isSavingSubscription) return; this.isSavingSubscription = true; this.adminApi.deleteSubscriptionRequest(item.id).pipe(finalize(() => { this.isSavingSubscription = false; this.refreshView(); })).subscribe({ next: () => { this.closeSubscriptionDelete(); this.loadSubscriptionRequests(true); }, error: err => this.handleApiError(err) }); }
	closeSubscriptionEdit(): void {
		if (this.isSavingSubscriptionEdit) return;
		document.body.style.overflow = this.subscriptionEditPreviousOverflow;
		this.subscriptionEditPreviousOverflow = '';
		this.subscriptionPendingEdit = null;
		this.subscriptionEditValidationError = '';
		this.refreshView();
	}
	saveSubscriptionEdit(): void {
		const item = this.subscriptionPendingEdit;
		if (!item || this.isSavingSubscriptionEdit) return;
		const phoneFields: Array<['whatsapp' | 'telegram' | 'paymentRecipient' | 'transferFrom', string, string]> = [
			['whatsapp', this.subscriptionEditDraft.whatsapp, 'رقم واتساب'],
			['telegram', this.subscriptionEditDraft.telegram, 'رقم تليجرام'],
			['paymentRecipient', this.subscriptionEditDraft.paymentRecipient, 'رقم التحويل إليه'],
			['transferFrom', this.subscriptionEditDraft.transferFrom, 'رقم التحويل منه']
		];
		phoneFields.forEach(([field]) => this.subscriptionEditPhoneTouched[field] = true);
		if (phoneFields.some(([, value, label]) => this.subscriptionEditPhoneError(value, label))) { this.subscriptionEditValidationError = ''; return; }
		this.subscriptionEditValidationError = '';
		const payload = Object.fromEntries(Object.entries(this.subscriptionEditDraft).map(([key, value]) => [key, String(value ?? '').trim()])) as Partial<SubscriptionRequest>;
		this.isSavingSubscriptionEdit = true;
		this.adminApi.updateSubscriptionRequest(item.id, payload).pipe(finalize(() => { this.isSavingSubscriptionEdit = false; this.refreshView(); })).subscribe({
			next: updated => {
				Object.assign(item, updated);
				item.groupType = updated.groupType || payload.groupType || '';
				this.isSavingSubscriptionEdit = false;
				this.closeSubscriptionEdit();
				this.statusMessage = 'تم تعديل بيانات الطالب بنجاح.';
				this.errorMessage = '';
				this.loadSubscriptionRequests(true);
			},
			error: err => {
				this.subscriptionEditValidationError = err?.error?.message || 'تعذر حفظ التعديلات.';
				this.errorMessage = '';
				this.refreshView();
			}
		});
	}
	openSubscriptionNote(item: SubscriptionRequest): void { this.closeSubscriptionActionMenu(); this.subscriptionNotePreviousOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden'; this.subscriptionPendingNote = item; this.subscriptionNoteDraft = item.adminNote || ''; this.errorMessage = ''; }
	closeSubscriptionNote(): void { if (this.isSavingSubscriptionNote) return; document.body.style.overflow = this.subscriptionNotePreviousOverflow; this.subscriptionNotePreviousOverflow = ''; this.subscriptionPendingNote = null; this.subscriptionNoteDraft = ''; this.refreshView(); }
	saveSubscriptionNote(): void { const item = this.subscriptionPendingNote; if (!item || this.isSavingSubscriptionNote) return; this.isSavingSubscriptionNote = true; this.adminApi.updateSubscriptionRequest(item.id, { adminNote: this.subscriptionNoteDraft.trim() }).pipe(finalize(() => { this.isSavingSubscriptionNote = false; this.refreshView(); })).subscribe({ next: updated => { Object.assign(item, updated); document.body.style.overflow = this.subscriptionNotePreviousOverflow; this.subscriptionNotePreviousOverflow = ''; this.subscriptionPendingNote = null; this.subscriptionNoteDraft = ''; this.statusMessage = 'تم حفظ المبلغ.'; this.errorMessage = ''; this.loadSubscriptionRequests(true); }, error: err => this.handleApiError(err) }); }
	formatSubscriptionDateTime(value: string | undefined): string {
		if (!value) return '—';
		const date = new Date(value);
		if (Number.isNaN(date.getTime())) return value;
		const pad = (part: number) => String(part).padStart(2, '0');
		const hours = date.getHours();
		const period = hours >= 12 ? 'PM' : 'AM';
		const hour12 = hours % 12 || 12;
		return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(hour12)}:${pad(date.getMinutes())} ${period}`;
	}
	formatSubscriptionDatePart(value: string | undefined): string { return this.formatSubscriptionDateTime(value).split(' ')[0]; }
	formatSubscriptionTimePart(value: string | undefined): string { return this.formatSubscriptionDateTime(value).split(' ').slice(1).join(' '); }
	async copySubscriptionCode(code: string): Promise<void> {
		if (!code) return;
		this.copiedSubscriptionCode = code;
		this.errorMessage = '';
		this.changeDetector.detectChanges();
		try {
			if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(code);
			else {
				const input = document.createElement('textarea'); input.value = code; input.style.position = 'fixed'; input.style.opacity = '0'; document.body.appendChild(input); input.focus(); input.select(); document.execCommand('copy'); input.remove();
			}
			window.setTimeout(() => { if (this.copiedSubscriptionCode === code) this.copiedSubscriptionCode = ''; }, 1600);
		} catch { this.copiedSubscriptionCode = ''; this.errorMessage = 'تعذر نسخ الكود، حاول مرة أخرى.'; }
	}
	async copySubscriptionTransferFrom(phone: string): Promise<void> {
		const normalized = String(phone || '').trim();
		if (!normalized || normalized === '—') return;
		this.copiedSubscriptionTransferFrom = normalized;
		this.errorMessage = '';
		this.changeDetector.detectChanges();
		try {
			if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(normalized);
			else {
				const input = document.createElement('textarea'); input.value = normalized; input.style.position = 'fixed'; input.style.opacity = '0'; document.body.appendChild(input); input.focus(); input.select(); document.execCommand('copy'); input.remove();
			}
			window.setTimeout(() => { if (this.copiedSubscriptionTransferFrom === normalized) this.copiedSubscriptionTransferFrom = ''; }, 1600);
		} catch { this.copiedSubscriptionTransferFrom = ''; this.errorMessage = 'تعذر نسخ الرقم، حاول مرة أخرى.'; }
	}
	async copySubscriptionTelegram(phone: string): Promise<void> {
		const normalized = String(phone || '').trim();
		if (!normalized || normalized === '—') return;
		this.copiedSubscriptionTelegram = normalized;
		this.errorMessage = '';
		this.changeDetector.detectChanges();
		try {
			if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(normalized);
			else { const input = document.createElement('textarea'); input.value = normalized; input.style.position = 'fixed'; input.style.opacity = '0'; document.body.appendChild(input); input.focus(); input.select(); document.execCommand('copy'); input.remove(); }
			window.setTimeout(() => { if (this.copiedSubscriptionTelegram === normalized) this.copiedSubscriptionTelegram = ''; }, 1600);
		} catch { this.copiedSubscriptionTelegram = ''; this.errorMessage = 'تعذر نسخ الرقم، حاول مرة أخرى.'; }
	}
	async copySubscriptionParentWhatsapp(phone: string): Promise<void> {
		const normalized = String(phone || '').trim();
		if (!normalized || normalized === '—') return;
		this.copiedSubscriptionParentWhatsapp = normalized;
		this.errorMessage = '';
		this.changeDetector.detectChanges();
		try {
			if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(normalized);
			else { const input = document.createElement('textarea'); input.value = normalized; input.style.position = 'fixed'; input.style.opacity = '0'; document.body.appendChild(input); input.focus(); input.select(); document.execCommand('copy'); input.remove(); }
			window.setTimeout(() => { if (this.copiedSubscriptionParentWhatsapp === normalized) this.copiedSubscriptionParentWhatsapp = ''; }, 1600);
		} catch { this.copiedSubscriptionParentWhatsapp = ''; this.errorMessage = 'تعذر نسخ رقم ولي الأمر، حاول مرة أخرى.'; }
	}
	approveSubscriptionRequest(item: SubscriptionRequest): void { this.adminApi.updateSubscriptionRequest(item.id, { status: 'approved' }).subscribe({ next: updated => { Object.assign(item, updated); this.statusMessage = 'تم اعتماد الطلب للمراجعة النهائية.'; }, error: err => this.handleApiError(err) }); }
	openSubscriptionIssue(item: SubscriptionRequest): void { this.subscriptionPendingIssue = item; this.subscriptionIssueDraft = ''; this.subscriptionIssueMessageSelections = []; this.errorMessage = ''; }
	toggleSubscriptionIssueMessage(key: string, event: Event): void { const checked = (event.target as HTMLInputElement).checked; this.subscriptionIssueMessageSelections = checked ? [...new Set([...this.subscriptionIssueMessageSelections, key])] : this.subscriptionIssueMessageSelections.filter(item => item !== key); }
	saveSubscriptionIssue(): void { if (!this.subscriptionPendingIssue) return; if (!this.subscriptionIssueMessageSelections.length && !this.subscriptionIssueDraft.trim()) { this.errorMessage = 'اختار رسالة أو اكتب تفاصيل إضافية لإرسالها للطالب.'; return; } const item = this.subscriptionPendingIssue; const selectedMessages = this.subscriptionIssueMessageOptions.filter(option => this.subscriptionIssueMessageSelections.includes(option.key)).map(option => option.message); const customMessage = this.subscriptionIssueDraft.trim(); const messageParts = [...selectedMessages, customMessage].filter(Boolean); const savedReason = messageParts.join('\n\n'); const whatsappMessage = messageParts.join('\n\n'); this.adminApi.issueSubscriptionProblem(item.id, savedReason).subscribe({ next: updated => { Object.assign(item, updated); this.openSubscriptionWhatsapp(updated, whatsappMessage, true); this.subscriptionPendingIssue = null; this.statusMessage = 'تم حفظ المشكلة وتجهيز رسالة واتساب بالرسائل المحددة.'; this.errorMessage = ''; }, error: err => this.handleApiError(err) }); }
	sendSubscriptionCode(item: SubscriptionRequest): void { this.adminApi.sendSubscriptionCode(item.id).subscribe({ next: updated => { Object.assign(item, updated); const whatsappUrl = this.getSubscriptionWhatsappUrl(updated, 'يارب يكون شهر مميز !', true); this.statusMessage = 'تم تخصيص الكود، جاري فتح واتساب برسالة الطالب.'; this.errorMessage = ''; this.loadSubscriptionRequests(true); window.location.assign(whatsappUrl); }, error: err => this.handleApiError(err) }); }
	withdrawSubscriptionRequest(item: SubscriptionRequest): void { if (item.status === 'withdrawn' || !window.confirm(`تأكيد تسجيل انسحاب ${item.name}؟ سيتم حفظ أن المبلغ تم استرداده.`)) return; this.adminApi.withdrawSubscriptionRequest(item.id).subscribe({ next: updated => { Object.assign(item, updated); this.statusMessage = 'تم تسجيل الانسحاب بنجاح وتم استرداد المبلغ.'; this.errorMessage = ''; this.closeSubscriptionActionMenu(); this.loadSubscriptionRequests(true); }, error: err => this.handleApiError(err) }); }
	getSubscriptionWhatsappUrl(item: SubscriptionRequest, heading: string, compact = false, rawMessage = false): string { const message = rawMessage ? heading : compact ? [heading, `كود التفعيل لشهر ${item.monthLabel || 'الحملة الحالية'}`, `الكود: ${item.assignedCode || '—'}`, `الاسم: ${item.name}`, `نوع المعادلة: ${item.program}`].join('\n') : [heading, `الرقم المرجعي: ${item.referenceCode || item.id}`, `الاسم: ${item.name}`, `واتساب: ${item.whatsapp}`, `تليجرام: ${item.telegram}`, `المشرف: ${item.supervisor}`, `نوع المعادلة: ${item.program}`, `حولت على رقم: ${item.paymentRecipient}`, `حولت من رقم: ${item.transferFrom}`, `وقت التحويل: ${item.transferAt}`, `المدرسة: ${item.school}`, item.assignedCode ? `الكود: ${item.assignedCode}` : '', item.issueReason ? `سبب المشكلة: ${item.issueReason}` : ''].filter(Boolean).join('\n'); const digits = item.whatsapp.replace(/\D/g, ''); const international = digits.startsWith('20') ? digits : digits.startsWith('0') ? `20${digits.slice(1)}` : `20${digits}`; return `https://api.whatsapp.com/send?phone=${international}&text=${encodeURIComponent(message)}`; }
	openSubscriptionWhatsapp(item: SubscriptionRequest, heading: string, rawMessage = false): void { window.open(this.getSubscriptionWhatsappUrl(item, heading, false, rawMessage), '_blank', 'noopener,noreferrer'); }
	openSubscriptionView(item: SubscriptionRequest): void { this.subscriptionViewPreviousOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden'; this.subscriptionPendingView = item; for (const kind of ['payment_receipt', 'identity_card']) { const key = `${item.id}:${kind}`; this.adminApi.getSubscriptionDocument(item.id, kind).subscribe({ next: blob => { const old = this.subscriptionDocumentPreviewUrls[key]; if (old) URL.revokeObjectURL(old); this.subscriptionDocumentPreviewUrls[key] = URL.createObjectURL(blob); this.refreshView(); }, error: err => this.handleApiError(err) }); } }
	closeSubscriptionView(): void { document.body.style.overflow = this.subscriptionViewPreviousOverflow; this.subscriptionViewPreviousOverflow = ''; this.subscriptionPendingView = null; this.refreshView(); }
	openSubscriptionSchoolPopup(school: string): void { this.subscriptionSchoolPopupText = school || ''; document.body.style.overflow = 'hidden'; this.refreshView(); }
	closeSubscriptionSchoolPopup(): void { this.subscriptionSchoolPopupText = null; document.body.style.overflow = ''; this.refreshView(); }
	@HostListener('document:keydown.escape')
	closeSubscriptionPopupsOnEscape(): void {
		if (this.subscriptionSchoolPopupText !== null) return this.closeSubscriptionSchoolPopup();
		if (this.subscriptionDocumentModal || this.subscriptionDocumentLoading) return this.closeSubscriptionDocument();
		if (this.subscriptionPendingView) return this.closeSubscriptionView();
		if (this.subscriptionPendingEdit) return this.closeSubscriptionEdit();
		if (this.subscriptionPendingDelete) return this.closeSubscriptionDelete();
		if (this.subscriptionPendingNote) return this.closeSubscriptionNote();
		if (this.subscriptionPendingIssue) { this.subscriptionPendingIssue = null; this.refreshView(); return; }
		if (this.subscriptionCampaignModalOpen) return this.closeSubscriptionCampaignModal();
		if (this.freeCodeCampaignModalOpen) return this.closeFreeCodeCampaignModal();
		if (this.freeCodeDetailCampaign) return this.closeFreeCodeCampaignDetails();
		if (this.customerImportPreview) return this.cancelCustomerImport();
		if (this.customerImportInstructionsOpen) return this.closeCustomerImportInstructions();
		if (this.customerPendingEdit) return this.closeCustomerEdit();
		if (this.customerPendingDeletion) return this.closeDeleteCustomerDialog();
		if (this.customerPendingNote) return this.closeCustomerNote();
		if (this.customerPendingReadNote) return this.closeCustomerReadNote();
		if (this.customerPendingView) return this.closeCustomerView();
		if (this.leadPendingDeletion) return this.closeDeleteLeadDialog();
		if (this.leadPendingNote) return this.closeLeadNote();
		if (this.leadPendingReadNote) return this.closeLeadReadNote();
		if (this.leadPendingView) return this.closeLeadView();
		if (this.wheelPendingDeletion) return this.closeDeleteWheelDialog();
		if (this.wheelPendingNote) return this.closeWheelNote();
		if (this.wheelPendingReadNote) return this.closeWheelReadNote();
		if (this.wheelPendingView) return this.closeWheelView();
		if (this.newsPendingDeletion) return this.closeNewsDeleteDialog();
	}
	openSubscriptionDocument(item: SubscriptionRequest, kind: 'payment_receipt' | 'identity_card'): void { this.closeSubscriptionDocument(false); this.subscriptionDocumentPreviousOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden'; this.subscriptionDocumentLoading = true; this.subscriptionDocumentModal = { item, kind, url: '', mimeType: '' }; this.adminApi.getSubscriptionDocument(item.id, kind).subscribe({ next: blob => { this.subscriptionDocumentModal = { item, kind, url: URL.createObjectURL(blob), mimeType: blob.type || 'application/octet-stream' }; this.subscriptionDocumentLoading = false; this.refreshView(); }, error: err => { this.closeSubscriptionDocument(false); this.handleApiError(err); } }); }
	closeSubscriptionDocument(refresh = true): void { if (this.subscriptionDocumentModal?.url) URL.revokeObjectURL(this.subscriptionDocumentModal.url); if (this.subscriptionDocumentModal || this.subscriptionDocumentLoading) document.body.style.overflow = this.subscriptionDocumentPreviousOverflow; this.subscriptionDocumentPreviousOverflow = ''; this.subscriptionDocumentModal = null; this.subscriptionDocumentLoading = false; if (refresh) this.refreshView(); }
	isSubscriptionDocumentImage(): boolean { return this.subscriptionDocumentModal?.mimeType.startsWith('image/') === true; }
	downloadSubscriptionDocument(): void { const modal = this.subscriptionDocumentModal; if (!modal?.url) return; const extension = modal.mimeType === 'application/pdf' ? 'pdf' : modal.mimeType.split('/')[1]?.replace('jpeg', 'jpg') || 'bin'; const label = modal.kind === 'payment_receipt' ? 'إيصال-الدفع' : 'صورة-البطاقة'; const anchor = document.createElement('a'); anchor.href = modal.url; anchor.download = `${label}-${modal.item.referenceCode || modal.item.id}.${extension}`; anchor.click(); }

	get hasCustomForm(): boolean {
		return ['home', 'faq', 'contact', 'subscription-details', 'subscription-engineering-ar', 'subscription-engineering-en', 'subscription-computers-ar', 'subscription-computers-en', 'news-app', 'news-equation', 'launch-offer'].includes(this.selectedPageKey);
	}

	get groupedPageOptions(): Array<{ group: string; pages: PageOption[] }> {
		const visiblePages = this.auth.isLeadsOnly()
			? this.pageOptions.filter(page => page.key === 'batch-2027')
			: this.fullAdminAccount
				? this.pageOptions
				: this.pageOptions.filter(page => this.auth.canAccessPage(page.key));
		const groups = visiblePages.reduce<Array<{ group: string; pages: PageOption[] }>>((result, page) => {
			const existingGroup = result.find(item => item.group === page.group);
			if (existingGroup) { existingGroup.pages.push(page); return result; }
			result.push({ group: page.group, pages: [page] });
			return result;
		}, []);
		const canAccessSubscriptionAdmin = this.auth.canAccessFeature('subscription-requests') || this.auth.canAccessFeature('subscription-codes') || this.auth.canAccessFeature('subscription-renewal-analysis');
		if (canAccessSubscriptionAdmin && !groups.some(item => item.group === 'الاشتراكات')) groups.push({ group: 'الاشتراكات', pages: [] });
		return groups;
	}
	sidebarPageTitle(page: PageOption): string { return page.title.replace(/\s*[—-]\s*دفعة 2027\s*$/u, ''); }

	private resolvePageKey(value: string | null): CmsPageKey {
		if (this.auth.isLeadsOnly()) return 'batch-2027';
		if (this.auth.getRole() !== 'admin') {
			const requested = this.pageOptions.find(item => item.key === value);
			if (requested && this.auth.canAccessPage(requested.key)) return requested.key;
			const permitted = this.pageOptions.find(item => this.auth.canAccessPage(item.key));
			return permitted?.key || 'batch-2027';
		}
		const page = this.pageOptions.find(item => item.key === value);
		return page?.key || 'batch-2027';
	}

	private resolveDataView(value: string | null): AdminDataView | null {
		const allowed: AdminDataView[] = ['overview', 'leads', 'customers', 'feedback', 'programs', 'wheel', 'free-codes', 'subscription-requests', 'subscription-codes', 'subscription-renewal-analysis', 'admins', 'analytics', 'finance', 'finance-payroll', 'finance-studio', 'finance-application'];
		if (!value || !allowed.includes(value as AdminDataView)) return null;
		const view = value as AdminDataView;
		if (this.employeeAccount && !this.canManageEmployees && view !== 'finance-payroll') return null;
		if (view === 'feedback') return this.auth.canAccessFeature('feedback') ? view : null;
		if (view === 'customers') return this.auth.canAccessFeature('customers') ? view : null;
		if (view === 'free-codes') return this.auth.canAccessFeature('free-codes') ? view : null;
		if (view === 'subscription-requests') return this.auth.canAccessFeature('subscription-requests') ? view : null;
		if (view === 'subscription-codes') return this.auth.canAccessFeature('subscription-codes') ? view : null;
		if (view === 'subscription-renewal-analysis') return this.auth.canAccessFeature('subscription-renewal-analysis') ? view : null;
		if (view === 'overview' || view === 'programs' || view === 'admins') {
			return this.auth.getRole() === 'admin' ? view : null;
		}
		if (view === 'analytics') return this.auth.canAccessFeature('analytics') || this.adminUsername === 'localadmin' ? view : null;
		if (view === 'finance') return this.auth.canAccessFeature('finance') ? view : null;
		if (view === 'finance-payroll') return this.auth.canAccessFeature('finance-payroll') ? view : null;
		if (view === 'finance-studio') return this.auth.canAccessFeature('finance-studio') ? view : null;
		if (view === 'finance-application') return this.auth.canAccessFeature('finance-application') ? view : null;
		return this.auth.canAccessFeature(view) ? view : null;
	}

	get leadsOnlyAccount(): boolean {
		return this.auth.isLeadsOnly();
	}

	get fullAdminAccount(): boolean { return this.auth.getRole() === 'admin'; }
	get employeeAccount(): boolean { return this.auth.getRole() === 'employee'; }
	get canManageEmployees(): boolean { return this.auth.getRole() === 'admin' || (this.auth.getRole() !== 'employee' && (this.auth.getPermissions().includes('*') || this.auth.getPermissions().includes('employees'))); }
	get employeeAccountId(): number | null { const permission = this.auth.getPermissions().find(item => /^employee:\d+$/.test(String(item || ''))); return permission ? Number(permission.slice('employee:'.length)) : null; }
	get employeeProfileActive(): boolean { return this.employeeAccount && /^employee-\d+$/.test(this.route.snapshot.fragment || ''); }

	canAccessPage(pageKey: string): boolean { return this.auth.canAccessPage(pageKey); }

	canAccessFeature(feature: 'leads' | 'customers' | 'wheel' | 'free-codes' | 'subscription-requests' | 'subscription-codes' | 'subscription-renewal-analysis' | 'feedback' | 'analytics' | 'finance' | 'finance-payroll' | 'finance-studio' | 'finance-application'): boolean { return this.auth.canAccessFeature(feature); }
	canAccessCustomerPermission(_permission: string): boolean { return this.auth.canAccessFeature('customers'); }
}
