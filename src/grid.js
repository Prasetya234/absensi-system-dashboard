// Pengaturan bersama untuk semua tabel AG Grid
import { themeQuartz } from 'ag-grid-community';
import { colors } from './theme';

// Tema tabel mengikuti warna aplikasi
export const gridTheme = themeQuartz.withParams({
  accentColor: colors.primary,
  fontFamily: 'inherit',
  fontSize: 13,
  headerBackgroundColor: '#F9FAFB',
  headerTextColor: colors.gray,
  headerFontWeight: 600,
  borderColor: colors.border,
  rowHoverColor: '#F5F7FB',
  selectedRowBackgroundColor: '#E3E8F4',
  wrapperBorderRadius: 12,
});

// Setiap kolom bisa diurutkan, difilter, dan diubah lebarnya
export const defaultColDef = {
  sortable: true,
  resizable: true,
  filter: true,
  flex: 1,
  minWidth: 100,
  wrapHeaderText: true, // judul kolom panjang turun ke baris berikutnya
  autoHeaderHeight: true,
};

// Pengaturan umum <AgGridReact {...gridProps} />
export const gridProps = {
  theme: gridTheme,
  defaultColDef,
  domLayout: 'autoHeight',
  pagination: true,
  paginationPageSize: 20,
  paginationPageSizeSelector: [10, 20, 50, 100],
  localeText: {
    noRowsToShow: 'Tidak ada data',
    loadingOoo: 'Memuat...',
    page: 'Hal',
    of: 'dari',
    to: '-',
    more: 'lainnya',
    firstPage: 'Halaman pertama',
    lastPage: 'Halaman terakhir',
    nextPage: 'Berikutnya',
    previousPage: 'Sebelumnya',
    pageSizeSelectorLabel: 'Baris per halaman:',
    filterOoo: 'Filter...',
    searchOoo: 'Cari...',
    contains: 'Mengandung',
    notContains: 'Tidak mengandung',
    equals: 'Sama dengan',
    notEqual: 'Tidak sama dengan',
    startsWith: 'Diawali',
    endsWith: 'Diakhiri',
    blank: 'Kosong',
    notBlank: 'Tidak kosong',
    lessThan: 'Kurang dari',
    greaterThan: 'Lebih dari',
    lessThanOrEqual: 'Kurang dari / sama',
    greaterThanOrEqual: 'Lebih dari / sama',
    inRange: 'Di antara',
    andCondition: 'DAN',
    orCondition: 'ATAU',
    applyFilter: 'Terapkan',
    resetFilter: 'Reset',
    clearFilter: 'Hapus',
  },
};
