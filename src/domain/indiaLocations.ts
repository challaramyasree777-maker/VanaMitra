import type { LgdHierarchyNode } from './seedData';

function makeDistrict(name: string, lat: number, lng: number, taluks?: string[]) {
  const tList = taluks && taluks.length > 0 ? taluks : [`${name} Sadar`, `${name} Rural`];
  return {
    name,
    lat,
    lng,
    taluks: tList.map((t) => ({ name: t, villages: [`${t} Main`, `${t} Block`] })),
  };
}

/**
 * Comprehensive Indian States & Union Territories directory (28 States + 8 UTs)
 * with major agricultural districts and approximate coordinates.
 */
export const EXTRA_INDIA_LOCATIONS: LgdHierarchyNode[] = [
  {
    state: 'Maharashtra',
    districts: [
      makeDistrict('Nashik', 19.9975, 73.7898, ['Nashik', 'Niphad', 'Malegaon', 'Sinnar']),
      makeDistrict('Pune', 18.5204, 73.8567, ['Baramati', 'Junnar', 'Shirur', 'Indapur']),
      makeDistrict('Nagpur', 21.1458, 79.0882, ['Nagpur', 'Katol', 'Kalmeshwar', 'Ramtek']),
      makeDistrict('Kolhapur', 16.705, 74.2433, ['Karvir', 'Shirol', 'Hatkanangale']),
      makeDistrict('Ahmednagar', 19.0948, 74.748, ['Rahuri', 'Sangamner', 'Kopargaon']),
      makeDistrict('Satara', 17.6805, 74.0183, ['Karad', 'Phaltan', 'Wai']),
      makeDistrict('Solapur', 17.6599, 75.9064, ['Pandharpur', 'Barshi', 'Malshiras']),
      makeDistrict('Amravati', 20.9374, 77.7796, ['Amravati', 'Achalpur', 'Morshi']),
      makeDistrict('Aurangabad', 19.8762, 75.3433, ['Paithan', 'Gangapur', 'Kannad']),
      makeDistrict('Latur', 18.4088, 76.5604, ['Latur', 'Udgir', 'Ausa']),
    ],
  },
  {
    state: 'Madhya Pradesh',
    districts: [
      makeDistrict('Indore', 22.7196, 75.8577, ['Indore', 'Mhow', 'Depalpur', 'Sanwer']),
      makeDistrict('Bhopal', 23.2599, 77.4126, ['Huzur', 'Berasia']),
      makeDistrict('Ujjain', 23.1765, 75.7885, ['Ujjain', 'Barnagar', 'Nagda', 'Khachrod']),
      makeDistrict('Jabalpur', 23.1815, 79.9864, ['Jabalpur', 'Sihora', 'Patan']),
      makeDistrict('Sehore', 23.2032, 77.0844, ['Sehore', 'Ashta', 'Ichhawar']),
      makeDistrict('Dewas', 22.9676, 76.0534, ['Dewas', 'Sonkatch', 'Bagli']),
      makeDistrict('Sagar', 23.8388, 78.7378, ['Sagar', 'Bina', 'Khurai']),
      makeDistrict('Gwalior', 26.2183, 78.1828, ['Gwalior', 'Dabra', 'Bhitarwar']),
      makeDistrict('Hoshangabad', 22.7519, 77.7289, ['Itarsi', 'Pipariya', 'Seoni Malwa']),
    ],
  },
  {
    state: 'Uttar Pradesh',
    districts: [
      makeDistrict('Lucknow', 26.8467, 80.9462, ['Lucknow', 'Malihabad', 'Mohanlalganj']),
      makeDistrict('Meerut', 28.9845, 77.7064, ['Meerut', 'Mawana', 'Sardhana']),
      makeDistrict('Agra', 27.1767, 78.0081, ['Agra', 'Fatehabad', 'Kiraoli']),
      makeDistrict('Varanasi', 25.3176, 82.9739, ['Varanasi', 'Pindra', 'Raja Talab']),
      makeDistrict('Kanpur Nagar', 26.4499, 80.3319, ['Kanpur', 'Bilhaur', 'Ghatampur']),
      makeDistrict('Prayagraj', 25.4358, 81.8463, ['Phulpur', 'Soraon', 'Karchhana']),
      makeDistrict('Gorakhpur', 26.7606, 83.3732, ['Gorakhpur', 'Sahjanwa', 'Bansgaon']),
      makeDistrict('Bareilly', 28.367, 79.4304, ['Bareilly', 'Aonla', 'Baheri']),
      makeDistrict('Muzaffarnagar', 29.4727, 77.7085, ['Muzaffarnagar', 'Jansath', 'Budhana']),
      makeDistrict('Jhansi', 25.4484, 78.5685, ['Jhansi', 'Mauranipur', 'Moth']),
    ],
  },
  {
    state: 'Punjab',
    districts: [
      makeDistrict('Ludhiana', 30.901, 75.8573, ['Ludhiana', 'Jagraon', 'Khanna', 'Samrala']),
      makeDistrict('Amritsar', 31.634, 74.8723, ['Amritsar', 'Ajnala', 'Baba Bakala']),
      makeDistrict('Patiala', 30.3398, 76.3869, ['Patiala', 'Nabha', 'Rajpura', 'Samana']),
      makeDistrict('Jalandhar', 31.326, 75.5762, ['Jalandhar', 'Nakodar', 'Phillaur']),
      makeDistrict('Bathinda', 30.211, 74.9455, ['Bathinda', 'Rampura Phul', 'Talwandi Sabo']),
      makeDistrict('Sangrur', 30.2458, 75.8421, ['Sangrur', 'Sunam', 'Dhuri']),
      makeDistrict('Moga', 30.8165, 75.1717, ['Moga', 'Bagha Purana', 'Nihal Singh Wala']),
    ],
  },
  {
    state: 'Haryana',
    districts: [
      makeDistrict('Karnal', 29.6857, 76.9905, ['Karnal', 'Assandh', 'Gharaunda', 'Nilokheri']),
      makeDistrict('Hisar', 29.1492, 75.7217, ['Hisar', 'Hansi', 'Barwala']),
      makeDistrict('Kurukshetra', 29.9695, 76.8783, ['Thanesar', 'Pehowa', 'Shahbad']),
      makeDistrict('Rohtak', 28.8955, 76.6066, ['Rohtak', 'Meham', 'Sampla']),
      makeDistrict('Sirsa', 29.5349, 75.0289, ['Sirsa', 'Dabwali', 'Ellenabad']),
      makeDistrict('Sonipat', 28.9931, 77.0151, ['Sonipat', 'Ganaur', 'Gohana']),
    ],
  },
  {
    state: 'Rajasthan',
    districts: [
      makeDistrict('Jaipur', 26.9124, 75.7873, ['Jaipur', 'Chomu', 'Shahpura', 'Bassi']),
      makeDistrict('Jodhpur', 26.2389, 73.0243, ['Jodhpur', 'Osian', 'Bilara', 'Phalodi']),
      makeDistrict('Kota', 25.2138, 75.8648, ['Ladpura', 'Ramganj Mandi', 'Sangod']),
      makeDistrict('Sri Ganganagar', 29.9038, 73.8772, ['Ganganagar', 'Suratgarh', 'Anupgarh']),
      makeDistrict('Bikaner', 28.0229, 73.3119, ['Bikaner', 'Nokha', 'Lunkaransar']),
      makeDistrict('Udaipur', 24.5854, 73.7125, ['Girwa', 'Mavli', 'Vallabhnagar']),
      makeDistrict('Alwar', 27.553, 76.6346, ['Alwar', 'Behror', 'Tijara']),
    ],
  },
  {
    state: 'Gujarat',
    districts: [
      makeDistrict('Ahmedabad', 23.0225, 72.5714, ['Daskroi', 'Sanand', 'Dholka', 'Viramgam']),
      makeDistrict('Rajkot', 22.3039, 70.8022, ['Rajkot', 'Gondal', 'Jetpur', 'Jasdan']),
      makeDistrict('Surat', 21.1702, 72.8311, ['Bardoli', 'Kamrej', 'Olpad']),
      makeDistrict('Anand', 22.5645, 72.9289, ['Anand', 'Petlad', 'Borsad', 'Umreth']),
      makeDistrict('Junagadh', 21.5222, 70.4579, ['Junagadh', 'Keshod', 'Mangrol']),
      makeDistrict('Banaskantha', 24.1724, 72.4346, ['Palanpur', 'Deesa', 'Dhanera']),
      makeDistrict('Vadodara', 22.3072, 73.1812, ['Vadodara', 'Padra', 'Dabhoi']),
    ],
  },
  {
    state: 'Bihar',
    districts: [
      makeDistrict('Patna', 25.5941, 85.1376, ['Patna Sadar', 'Barh', 'Danapur', 'Bihta']),
      makeDistrict('Muzaffarpur', 26.1209, 85.3647, ['Muzaffarpur', 'Kanti', 'Motipur']),
      makeDistrict('Gaya', 24.7914, 85.0002, ['Gaya', 'Bodh Gaya', 'Sherghati']),
      makeDistrict('Bhagalpur', 25.2425, 86.9842, ['Bhagalpur', 'Sultanganj', 'Naugachhia']),
      makeDistrict('Purnia', 25.7771, 87.4753, ['Purnia', 'Banmankhi', 'Dhamdaha']),
      makeDistrict('Darbhanga', 26.1542, 85.8918, ['Darbhanga', 'Benipur', 'Biraul']),
    ],
  },
  {
    state: 'West Bengal',
    districts: [
      makeDistrict('Purba Bardhaman', 23.2324, 87.8615, ['Bardhaman', 'Kalna', 'Katwa']),
      makeDistrict('Hooghly', 22.9089, 88.3967, ['Chinsurah', 'Arambagh', 'Serampore']),
      makeDistrict('Nadia', 23.471, 88.5565, ['Krishnanagar', 'Kalyani', 'Ranaghat']),
      makeDistrict('Murshidabad', 24.1759, 88.2802, ['Berhampore', 'Lalbagh', 'Kandi']),
      makeDistrict('Paschim Medinipur', 22.4257, 87.3199, ['Midnapore', 'Kharagpur', 'Ghatal']),
      makeDistrict('Jalpaiguri', 26.5435, 88.7205, ['Jalpaiguri', 'Malbazar', 'Dhupguri']),
    ],
  },
  {
    state: 'Odisha',
    districts: [
      makeDistrict('Cuttack', 20.4625, 85.883, ['Cuttack', 'Athagarh', 'Banki']),
      makeDistrict('Sambalpur', 21.4669, 83.9812, ['Sambalpur', 'Rairakhol', 'Kuchinda']),
      makeDistrict('Bargarh', 21.3356, 83.6189, ['Bargarh', 'Padampur', 'Attabira']),
      makeDistrict('Ganjam', 19.3874, 85.0515, ['Berhampur', 'Chhatrapur', 'Aska']),
      makeDistrict('Puri', 19.8135, 85.8312, ['Puri', 'Nimapada', 'Pipili']),
      makeDistrict('Balasore', 21.4934, 86.9135, ['Balasore', 'Soro', 'Jaleswar']),
    ],
  },
  {
    state: 'Kerala',
    districts: [
      makeDistrict('Palakkad', 10.7867, 76.6548, ['Palakkad', 'Chittur', 'Alathur', 'Ottapalam']),
      makeDistrict('Wayanad', 11.6854, 76.132, ['Sulthan Bathery', 'Mananthavady', 'Vythiri']),
      makeDistrict('Thrissur', 10.5276, 76.2144, ['Thrissur', 'Chalakudy', 'Kodungallur']),
      makeDistrict('Alappuzha', 9.4981, 76.3388, ['Kuttanad', 'Cherthala', 'Mavelikara']),
      makeDistrict('Idukki', 9.9189, 77.1025, ['Thodupuzha', 'Devikulam', 'Udumbanchola']),
      makeDistrict('Kozhikode', 11.2588, 75.7804, ['Kozhikode', 'Vadakara', 'Koyilandy']),
    ],
  },
  {
    state: 'Chhattisgarh',
    districts: [
      makeDistrict('Raipur', 21.2514, 81.6296, ['Raipur', 'Arang', 'Abhanpur']),
      makeDistrict('Durg', 21.1904, 81.2849, ['Durg', 'Patan', 'Dhamdha']),
      makeDistrict('Bilaspur', 22.0797, 82.1409, ['Bilaspur', 'Takhatpur', 'Masturi']),
      makeDistrict('Dhamtari', 20.7072, 81.5498, ['Dhamtari', 'Kurud', 'Nagri']),
    ],
  },
  {
    state: 'Jharkhand',
    districts: [
      makeDistrict('Ranchi', 23.3441, 85.3096, ['Ranchi', 'Kanke', 'Ormanjhi']),
      makeDistrict('Hazaribagh', 23.9925, 85.3637, ['Hazaribagh', 'Barhi', 'Ichak']),
      makeDistrict('Deoghar', 24.4852, 86.6948, ['Deoghar', 'Madhupur']),
      makeDistrict('East Singhbhum', 22.8046, 86.2029, ['Jamshedpur', 'Ghatsila']),
    ],
  },
  {
    state: 'Assam',
    districts: [
      makeDistrict('Kamrup', 26.1445, 91.7362, ['Guwahati', 'Rangia', 'Hajo']),
      makeDistrict('Nagaon', 26.348, 92.6838, ['Nagaon', 'Kaliabor', 'Hojai']),
      makeDistrict('Jorhat', 26.7509, 94.2037, ['Jorhat', 'Titabor']),
      makeDistrict('Dibrugarh', 27.4728, 94.912, ['Dibrugarh', 'Naharkatiya']),
    ],
  },
  {
    state: 'Uttarakhand',
    districts: [
      makeDistrict('Udham Singh Nagar', 28.9845, 79.4141, ['Rudrapur', 'Kashipur', 'Khatima']),
      makeDistrict('Haridwar', 29.9457, 78.1642, ['Haridwar', 'Roorkee', 'Laksar']),
      makeDistrict('Dehradun', 30.3165, 78.0322, ['Dehradun', 'Vikasnagar', 'Rishikesh']),
      makeDistrict('Nainital', 29.3919, 79.4542, ['Haldwani', 'Ramnagar']),
    ],
  },
  {
    state: 'Himachal Pradesh',
    districts: [
      makeDistrict('Shimla', 31.1048, 77.1734, ['Shimla', 'Rohru', 'Theog']),
      makeDistrict('Kangra', 32.0998, 76.2691, ['Dharamshala', 'Palampur', 'Nurpur']),
      makeDistrict('Solan', 30.9045, 77.0967, ['Solan', 'Nalagarh', 'Arki']),
      makeDistrict('Kullu', 31.9579, 77.1095, ['Kullu', 'Manali', 'Banjar']),
    ],
  },
  {
    state: 'Goa',
    districts: [
      makeDistrict('North Goa', 15.4909, 73.8278, ['Bardez', 'Tiswadi', 'Ponda']),
      makeDistrict('South Goa', 15.2832, 74.124, ['Salcete', 'Margao', 'Quepem']),
    ],
  },
  {
    state: 'Tripura',
    districts: [
      makeDistrict('West Tripura', 23.8315, 91.2868, ['Agartala', 'Mohanpur']),
      makeDistrict('Gomati', 23.5327, 91.4876, ['Udaipur', 'Amarpur']),
    ],
  },
  {
    state: 'Meghalaya',
    districts: [
      makeDistrict('East Khasi Hills', 25.5788, 91.8933, ['Shillong', 'Mawphlang']),
      makeDistrict('West Garo Hills', 25.5141, 90.2032, ['Tura', 'Dadenggiri']),
    ],
  },
  {
    state: 'Manipur',
    districts: [
      makeDistrict('Imphal West', 24.817, 93.9368, ['Lamphelpat', 'Wangoi']),
      makeDistrict('Thoubal', 24.6377, 93.9986, ['Thoubal', 'Lilong']),
    ],
  },
  {
    state: 'Nagaland',
    districts: [
      makeDistrict('Dimapur', 25.9091, 93.7266, ['Dimapur', 'Chumukedima']),
      makeDistrict('Kohima', 25.6751, 94.1086, ['Kohima', 'Jakhama']),
    ],
  },
  {
    state: 'Arunachal Pradesh',
    districts: [
      makeDistrict('Papum Pare', 27.1024, 93.692, ['Itanagar', 'Doimukh']),
      makeDistrict('East Siang', 28.066, 95.3263, ['Pasighat', 'Mebo']),
    ],
  },
  {
    state: 'Mizoram',
    districts: [
      makeDistrict('Aizawl', 23.7271, 92.7176, ['Aizawl', 'Darlawn']),
      makeDistrict('Kolasib', 24.2244, 92.6793, ['Kolasib', 'Bilkhawthlir']),
    ],
  },
  {
    state: 'Sikkim',
    districts: [
      makeDistrict('Gangtok', 27.3314, 88.6138, ['Gangtok', 'Pakyong']),
      makeDistrict('Namchi', 27.167, 88.3652, ['Namchi', 'Ravongla']),
    ],
  },
  // Union Territories
  {
    state: 'Delhi',
    districts: [
      makeDistrict('North West Delhi', 28.7495, 77.0565, ['Alipur', 'Kanjhawala']),
      makeDistrict('South West Delhi', 28.5823, 77.05, ['Najafgarh', 'Kapashera']),
    ],
  },
  {
    state: 'Jammu and Kashmir',
    districts: [
      makeDistrict('Jammu', 32.7266, 74.857, ['Jammu', 'RS Pura', 'Akhnoor']),
      makeDistrict('Anantnag', 33.7311, 75.1487, ['Anantnag', 'Bijbehara', 'Pahalgam']),
      makeDistrict('Baramulla', 34.209, 74.3429, ['Baramulla', 'Sopore', 'Pattan']),
    ],
  },
  {
    state: 'Ladakh',
    districts: [
      makeDistrict('Leh', 34.1526, 77.5771, ['Leh', 'Nubra']),
      makeDistrict('Kargil', 34.5539, 76.1349, ['Kargil', 'Zanskar']),
    ],
  },
  {
    state: 'Puducherry',
    districts: [
      makeDistrict('Puducherry', 11.9416, 79.8083, ['Oulgaret', 'Villianur']),
      makeDistrict('Karaikal', 10.9254, 79.838, ['Karaikal', 'Thirunallar']),
    ],
  },
  {
    state: 'Chandigarh',
    districts: [makeDistrict('Chandigarh', 30.7333, 76.7794, ['Chandigarh'])],
  },
  {
    state: 'Andaman and Nicobar Islands',
    districts: [
      makeDistrict('South Andaman', 11.6234, 92.7265, ['Port Blair', 'Ferrargunj']),
    ],
  },
  {
    state: 'Dadra and Nagar Haveli and Daman and Diu',
    districts: [
      makeDistrict('Dadra and Nagar Haveli', 20.2738, 73.0169, ['Silvassa']),
      makeDistrict('Daman', 20.3974, 72.8328, ['Daman']),
    ],
  },
  {
    state: 'Lakshadweep',
    districts: [makeDistrict('Lakshadweep', 10.5667, 72.6417, ['Kavaratti'])],
  },
];
