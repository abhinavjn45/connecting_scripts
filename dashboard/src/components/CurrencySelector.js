import React from 'react';
import Select from 'react-select';

export const currencyOptions = [
  { value: 'AFN', label: 'Afghan Afghani (؋)', countryCode: 'af' },
  { value: 'ALL', label: 'Albanian Lek (L)', countryCode: 'al' },
  { value: 'DZD', label: 'Algerian Dinar (د.ج)', countryCode: 'dz' },
  { value: 'EUR', label: 'Euro (€)', countryCode: 'eu' },
  { value: 'AOA', label: 'Angolan Kwanza (Kz)', countryCode: 'ao' },
  { value: 'XCD', label: 'East Caribbean Dollar ($)', countryCode: 'ag' },
  { value: 'ARS', label: 'Argentine Peso ($)', countryCode: 'ar' },
  { value: 'AMD', label: 'Armenian Dram (֏)', countryCode: 'am' },
  { value: 'AUD', label: 'Australian Dollar (A$)', countryCode: 'au' },
  { value: 'AZN', label: 'Azerbaijani Manat (₼)', countryCode: 'az' },
  { value: 'BSD', label: 'Bahamian Dollar (B$)', countryCode: 'bs' },
  { value: 'BHD', label: 'Bahraini Dinar (ب.د)', countryCode: 'bh' },
  { value: 'BDT', label: 'Bangladeshi Taka (৳)', countryCode: 'bd' },
  { value: 'BBD', label: 'Barbadian Dollar (Bds$)', countryCode: 'bb' },
  { value: 'BYN', label: 'Belarusian Ruble (Br)', countryCode: 'by' },
  { value: 'BZD', label: 'Belize Dollar ($)', countryCode: 'bz' },
  { value: 'XOF', label: 'West African CFA Franc (CFA)', countryCode: 'bj' },
  { value: 'BMD', label: 'Bermudian Dollar ($)', countryCode: 'bm' },
  { value: 'BTN', label: 'Bhutanese Ngultrum (Nu.)', countryCode: 'bt' },
  { value: 'BOB', label: 'Bolivian Boliviano (Bs.)', countryCode: 'bo' },
  { value: 'BAM', label: 'Bosnia-Herzegovina Convertible Mark (KM)', countryCode: 'ba' },
  { value: 'BWP', label: 'Botswana Pula (P)', countryCode: 'bw' },
  { value: 'BRL', label: 'Brazilian Real (R$)', countryCode: 'br' },
  { value: 'BND', label: 'Brunei Dollar (B$)', countryCode: 'bn' },
  { value: 'BGN', label: 'Bulgarian Lev (лв)', countryCode: 'bg' },
  { value: 'BIF', label: 'Burundian Franc (FBu)', countryCode: 'bi' },
  { value: 'KHR', label: 'Cambodian Riel (៛)', countryCode: 'kh' },
  { value: 'CAD', label: 'Canadian Dollar (C$)', countryCode: 'ca' },
  { value: 'CVE', label: 'Cape Verdean Escudo ($)', countryCode: 'cv' },
  { value: 'KYD', label: 'Cayman Islands Dollar ($)', countryCode: 'ky' },
  { value: 'CLP', label: 'Chilean Peso ($)', countryCode: 'cl' },
  { value: 'CNY', label: 'Chinese Yuan (¥)', countryCode: 'cn' },
  { value: 'COP', label: 'Colombian Peso ($)', countryCode: 'co' },
  { value: 'KMF', label: 'Comorian Franc (CF)', countryCode: 'km' },
  { value: 'CDF', label: 'Congolese Franc (FC)', countryCode: 'cd' },
  { value: 'CRC', label: 'Costa Rican Colón (₡)', countryCode: 'cr' },
  { value: 'HRK', label: 'Croatian Kuna (kn)', countryCode: 'hr' },
  { value: 'CUP', label: 'Cuban Peso (₱)', countryCode: 'cu' },
  { value: 'CZK', label: 'Czech Koruna (Kč)', countryCode: 'cz' },
  { value: 'DKK', label: 'Danish Krone (kr)', countryCode: 'dk' },
  { value: 'DJF', label: 'Djiboutian Franc (Fdj)', countryCode: 'dj' },
  { value: 'DOP', label: 'Dominican Peso (RD$)', countryCode: 'do' },
  { value: 'EGP', label: 'Egyptian Pound (£)', countryCode: 'eg' },
  { value: 'SVC', label: 'Salvadoran Colón ($)', countryCode: 'sv' },
  { value: 'ERN', label: 'Eritrean Nakfa (Nfk)', countryCode: 'er' },
  { value: 'SZL', label: 'Swazi Lilangeni (E)', countryCode: 'sz' },
  { value: 'ETB', label: 'Ethiopian Birr (Br)', countryCode: 'et' },
  { value: 'FJD', label: 'Fijian Dollar (FJ$)', countryCode: 'fj' },
  { value: 'GMD', label: 'Gambian Dalasi (D)', countryCode: 'gm' },
  { value: 'GEL', label: 'Georgian Lari (₾)', countryCode: 'ge' },
  { value: 'GHS', label: 'Ghanaian Cedi (GH₵)', countryCode: 'gh' },
  { value: 'GIP', label: 'Gibraltar Pound (£)', countryCode: 'gi' },
  { value: 'GTQ', label: 'Guatemalan Quetzal (Q)', countryCode: 'gt' },
  { value: 'GNF', label: 'Guinean Franc (FG)', countryCode: 'gn' },
  { value: 'GYD', label: 'Guyanese Dollar ($)', countryCode: 'gy' },
  { value: 'HTG', label: 'Haitian Gourde (G)', countryCode: 'ht' },
  { value: 'HNL', label: 'Honduran Lempira (L)', countryCode: 'hn' },
  { value: 'HKD', label: 'Hong Kong Dollar (HK$)', countryCode: 'hk' },
  { value: 'HUF', label: 'Hungarian Forint (Ft)', countryCode: 'hu' },
  { value: 'ISK', label: 'Icelandic Króna (kr)', countryCode: 'is' },
  { value: 'INR', label: 'Indian Rupee (₹)', countryCode: 'in' },
  { value: 'IDR', label: 'Indonesian Rupiah (Rp)', countryCode: 'id' },
  { value: 'IRR', label: 'Iranian Rial (﷼)', countryCode: 'ir' },
  { value: 'IQD', label: 'Iraqi Dinar (ع.د)', countryCode: 'iq' },
  { value: 'ILS', label: 'Israeli New Shekel (₪)', countryCode: 'il' },
  { value: 'JMD', label: 'Jamaican Dollar (J$)', countryCode: 'jm' },
  { value: 'JPY', label: 'Japanese Yen (¥)', countryCode: 'jp' },
  { value: 'JOD', label: 'Jordanian Dinar (د.ا)', countryCode: 'jo' },
  { value: 'KZT', label: 'Kazakhstani Tenge (₸)', countryCode: 'kz' },
  { value: 'KES', label: 'Kenyan Shilling (KSh)', countryCode: 'ke' },
  { value: 'KWD', label: 'Kuwaiti Dinar (د.ك)', countryCode: 'kw' },
  { value: 'KGS', label: 'Kyrgyzstani Som (с)', countryCode: 'kg' },
  { value: 'LAK', label: 'Lao Kip (₭)', countryCode: 'la' },
  { value: 'LBP', label: 'Lebanese Pound (ل.ل)', countryCode: 'lb' },
  { value: 'LSL', label: 'Lesotho Loti (L)', countryCode: 'ls' },
  { value: 'LRD', label: 'Liberian Dollar ($)', countryCode: 'lr' },
  { value: 'LYD', label: 'Libyan Dinar (ل.د)', countryCode: 'ly' },
  { value: 'MOP', label: 'Macanese Pataca (P)', countryCode: 'mo' },
  { value: 'MKD', label: 'Macedonian Denar (ден)', countryCode: 'mk' },
  { value: 'MGA', label: 'Malagasy Ariary (Ar)', countryCode: 'mg' },
  { value: 'MWK', label: 'Malawian Kwacha (MK)', countryCode: 'mw' },
  { value: 'MYR', label: 'Malaysian Ringgit (RM)', countryCode: 'my' },
  { value: 'MVR', label: 'Maldivian Rufiyaa (Rf)', countryCode: 'mv' },
  { value: 'MRU', label: 'Mauritanian Ouguiya (UM)', countryCode: 'mr' },
  { value: 'MUR', label: 'Mauritian Rupee (₨)', countryCode: 'mu' },
  { value: 'MXN', label: 'Mexican Peso ($)', countryCode: 'mx' },
  { value: 'MDL', label: 'Moldovan Leu (L)', countryCode: 'md' },
  { value: 'MNT', label: 'Mongolian Tögrög (₮)', countryCode: 'mn' },
  { value: 'MAD', label: 'Moroccan Dirham (د.م.)', countryCode: 'ma' },
  { value: 'MZN', label: 'Mozambican Metical (MT)', countryCode: 'mz' },
  { value: 'MMK', label: 'Myanmar Kyat (Ks)', countryCode: 'mm' },
  { value: 'NAD', label: 'Namibian Dollar ($)', countryCode: 'na' },
  { value: 'NPR', label: 'Nepalese Rupee (रू)', countryCode: 'np' },
  { value: 'NZD', label: 'New Zealand Dollar (NZ$)', countryCode: 'nz' },
  { value: 'NIO', label: 'Nicaraguan Córdoba (C$)', countryCode: 'ni' },
  { value: 'NGN', label: 'Nigerian Naira (₦)', countryCode: 'ng' },
  { value: 'NOK', label: 'Norwegian Krone (kr)', countryCode: 'no' },
  { value: 'OMR', label: 'Omani Rial (ر.ع.)', countryCode: 'om' },
  { value: 'PKR', label: 'Pakistani Rupee (₨)', countryCode: 'pk' },
  { value: 'PAB', label: 'Panamanian Balboa (B/.)', countryCode: 'pa' },
  { value: 'PGK', label: 'Papua New Guinean Kina (K)', countryCode: 'pg' },
  { value: 'PYG', label: 'Paraguayan Guaraní (₲)', countryCode: 'py' },
  { value: 'PEN', label: 'Peruvian Sol (S/)', countryCode: 'pe' },
  { value: 'PHP', label: 'Philippine Peso (₱)', countryCode: 'ph' },
  { value: 'PLN', label: 'Polish Złoty (zł)', countryCode: 'pl' },
  { value: 'QAR', label: 'Qatari Riyal (ر.ق)', countryCode: 'qa' },
  { value: 'RON', label: 'Romanian Leu (lei)', countryCode: 'ro' },
  { value: 'RUB', label: 'Russian Ruble (₽)', countryCode: 'ru' },
  { value: 'RWF', label: 'Rwandan Franc (FRw)', countryCode: 'rw' },
  { value: 'SAR', label: 'Saudi Riyal (ر.س)', countryCode: 'sa' },
  { value: 'RSD', label: 'Serbian Dinar (дин.)', countryCode: 'rs' },
  { value: 'SCR', label: 'Seychellois Rupee (₨)', countryCode: 'sc' },
  { value: 'SLL', label: 'Sierra Leonean Leone (Le)', countryCode: 'sl' },
  { value: 'SGD', label: 'Singapore Dollar (S$)', countryCode: 'sg' },
  { value: 'SOS', label: 'Somali Shilling (Sh.so.)', countryCode: 'so' },
  { value: 'ZAR', label: 'South African Rand (R)', countryCode: 'za' },
  { value: 'KRW', label: 'South Korean Won (₩)', countryCode: 'kr' },
  { value: 'LKR', label: 'Sri Lankan Rupee (Rs)', countryCode: 'lk' },
  { value: 'SDG', label: 'Sudanese Pound (ج.س.)', countryCode: 'sd' },
  { value: 'SRD', label: 'Surinamese Dollar ($)', countryCode: 'sr' },
  { value: 'SEK', label: 'Swedish Krona (kr)', countryCode: 'se' },
  { value: 'CHF', label: 'Swiss Franc (CHF)', countryCode: 'ch' },
  { value: 'SYP', label: 'Syrian Pound (£S)', countryCode: 'sy' },
  { value: 'TWD', label: 'New Taiwan Dollar (NT$)', countryCode: 'tw' },
  { value: 'TJS', label: 'Tajikistani Somoni (SM)', countryCode: 'tj' },
  { value: 'TZS', label: 'Tanzanian Shilling (TSh)', countryCode: 'tz' },
  { value: 'THB', label: 'Thai Baht (฿)', countryCode: 'th' },
  { value: 'TOP', label: 'Tongan Paʻanga (T$)', countryCode: 'to' },
  { value: 'TTD', label: 'Trinidad and Tobago Dollar (TT$)', countryCode: 'tt' },
  { value: 'TND', label: 'Tunisian Dinar (د.ت)', countryCode: 'tn' },
  { value: 'TRY', label: 'Turkish Lira (₺)', countryCode: 'tr' },
  { value: 'TMT', label: 'Turkmenistani Manat (T)', countryCode: 'tm' },
  { value: 'UGX', label: 'Ugandan Shilling (USh)', countryCode: 'ug' },
  { value: 'UAH', label: 'Ukrainian Hryvnia (₴)', countryCode: 'ua' },
  { value: 'USD', label: 'United States Dollar ($)', countryCode: 'us' },
  { value: 'UYU', label: 'Uruguayan Peso ($U)', countryCode: 'uy' },
  { value: 'UZS', label: 'Uzbekistani Som (soʻm)', countryCode: 'uz' },
  { value: 'VUV', label: 'Vanuatu Vatu (VT)', countryCode: 'vu' },
  { value: 'VES', label: 'Venezuelan Bolívar (Bs.S.)', countryCode: 've' },
  { value: 'VND', label: 'Vietnamese Đồng (₫)', countryCode: 'vn' },
  { value: 'YER', label: 'Yemeni Rial (﷼)', countryCode: 'ye' },
  { value: 'ZMW', label: 'Zambian Kwacha (ZK)', countryCode: 'zm' },
  { value: 'ZWL', label: 'Zimbabwean Dollar (Z$)', countryCode: 'zw' }
];

// Custom styles to match the application's existing form-input style
const customStyles = {
  control: (provided, state) => ({
    ...provided,
    backgroundColor: 'var(--bg-color)',
    borderColor: state.isFocused ? 'var(--primary-color)' : 'var(--border-color)',
    borderRadius: '8px',
    minHeight: '42px',
    boxShadow: state.isFocused ? '0 0 0 3px rgba(77, 68, 197, 0.15)' : 'none',
    '&:hover': {
      borderColor: state.isFocused ? 'var(--primary-color)' : 'var(--border-color)',
    }
  }),
  menu: (provided) => ({
    ...provided,
    backgroundColor: 'var(--surface-color)',
    border: '1px solid var(--border-color)',
    borderRadius: '8px',
    boxShadow: '0 10px 25px rgba(0,0,0,0.1)',
    zIndex: 9999
  }),
  option: (provided, state) => ({
    ...provided,
    backgroundColor: state.isSelected 
      ? 'var(--primary-color)' 
      : state.isFocused 
        ? 'rgba(77, 68, 197, 0.1)' 
        : 'transparent',
    color: state.isSelected ? '#fff' : 'var(--text-color)',
    cursor: 'pointer',
    '&:hover': {
      backgroundColor: state.isSelected ? 'var(--primary-color)' : 'rgba(77, 68, 197, 0.1)',
    }
  }),
  singleValue: (provided) => ({
    ...provided,
    color: 'var(--text-color)',
  }),
  input: (provided) => ({
    ...provided,
    color: 'var(--text-color)',
  })
};

const formatOptionLabel = ({ label, countryCode }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
    {countryCode ? (
      <img 
        src={`https://flagcdn.com/w20/${countryCode}.png`} 
        srcSet={`https://flagcdn.com/w40/${countryCode}.png 2x`}
        alt={countryCode} 
        style={{ width: '20px', height: '15px', objectFit: 'cover', borderRadius: '2px' }} 
      />
    ) : null}
    <span>{label}</span>
  </div>
);

export default function CurrencySelector({ value, onChange, name }) {
  // Try to find exact match
  let selectedOption = currencyOptions.find(opt => opt.value === value) || null;
  
  // If no match but we have a value, just display it textually (fallback)
  if (!selectedOption && value) {
    selectedOption = { value: value, label: value };
  }

  const handleChange = (selected) => {
    // Mimic standard native event so existing handleChange functions work
    const e = {
      target: {
        name: name,
        value: selected ? selected.value : ''
      }
    };
    onChange(e);
  };

  return (
    <Select
      options={currencyOptions}
      value={selectedOption}
      onChange={handleChange}
      styles={customStyles}
      formatOptionLabel={formatOptionLabel}
      placeholder="Search currency..."
      isClearable={false}
      isSearchable={true}
    />
  );
}

export const getCurrencySymbol = (code) => {
  const option = currencyOptions.find(opt => opt.value === code);
  if (option && option.label) {
    const match = option.label.match(/\(([^)]+)\)$/);
    if (match) return match[1];
  }
  return code || '';
};
