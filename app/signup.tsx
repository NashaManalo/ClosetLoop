import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useRouter } from "expo-router";
import { collection, getDocs, query, where } from "firebase/firestore";
import React, { useState } from "react";
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { signUp } from "../src/auth/signup";
import { db } from "../src/firebase/firebaseConfig";

const regions = ["NCR"] as const;
type RegionType = (typeof regions)[number];

const municipalities: Record<RegionType, string[]> = {
  NCR: [
    "Caloocan City",
    "Las Piñas City",
    "Makati City",
    "Malabon City",
    "Mandaluyong City",
    "Manila",
    "Marikina City",
    "Muntinlupa City",
    "Navotas City",
    "Parañaque City",
    "Pasay City",
    "Pasig City",
    "Pateros",
    "Quezon City",
    "San Juan City",
    "Taguig City",
    "Valenzuela City",
  ],
};

function sortBarangayNames(a: string, b: string) {
  const getParts = (value: string) => {
    const match =
      value.match(/^(.*?)(\d+)$/) || value.match(/^(.*?)(\d+)(\D.*)?$/);

    if (!match) return null;

    return {
      prefix: match[1].trim(),
      number: parseInt(match[2], 10),
    };
  };

  const partA = getParts(a);
  const partB = getParts(b);

  if (
    partA &&
    partB &&
    partA.prefix.toLowerCase() === partB.prefix.toLowerCase()
  ) {
    return partA.number - partB.number;
  }

  return a.localeCompare(b);
}

export const barangays: Record<string, string[]> = {
  "Caloocan City": [
    "Bagumbayan",
    "Baesa",
    "Bagumbong",
    "Bagumbayan East",
    "Bagumbayan West",
    "Bagumbayan Central",
    "Bagong Barrio",
    "Bagong Barrio Extension",
    "Bagong Barrio Norte",
    "Bagong Barrio Sur",
    "Bayanihan",
    "Bayan-Bayanan",
    "Barangay 1",
    "Barangay 2",
    "Barangay 3",
    "Barangay 4",
    "Barangay 5",
    "Barangay 6",
    "Barangay 7",
    "Barangay 8",
    "Barangay 9",
    "Barangay 10",
    "Barangay 11",
    "Barangay 12",
    "Barangay 13",
    "Barangay 14",
    "Barangay 15",
    "Barangay 16",
    "Barangay 17",
    "Barangay 18",
    "Barangay 19",
    "Barangay 20",
    "Barangay 21",
    "Barangay 22",
    "Barangay 23",
    "Barangay 24",
    "Barangay 25",
    "Barangay 26",
    "Barangay 27",
    "Barangay 28",
    "Barangay 29",
    "Barangay 30",
    "Barangay 31",
    "Barangay 32",
    "Barangay 33",
    "Barangay 34",
    "Barangay 35",
    "Barangay 36",
    "Barangay 37",
    "Barangay 38",
    "Barangay 39",
    "Barangay 40",
    "Barangay 41",
    "Barangay 42",
    "Barangay 43",
    "Barangay 44",
    "Barangay 45",
    "Barangay 46",
    "Barangay 47",
    "Barangay 48",
    "Barangay 49",
    "Barangay 50",
    "Barangay 51",
    "Barangay 52",
    "Barangay 53",
    "Barangay 54",
    "Barangay 55",
    "Barangay 56",
    "Barangay 57",
    "Barangay 58",
    "Barangay 59",
    "Barangay 60",
    "Barangay 61",
    "Barangay 62",
    "Barangay 63",
    "Barangay 64",
    "Barangay 65",
    "Barangay 66",
    "Barangay 67",
    "Barangay 68",
    "Barangay 69",
    "Barangay 70",
    "Barangay 71",
    "Barangay 72",
    "Barangay 73",
    "Barangay 74",
    "Barangay 75",
    "Barangay 76",
    "Barangay 77",
    "Barangay 78",
    "Barangay 79",
    "Barangay 80",
    "Barangay 81",
    "Barangay 82",
    "Barangay 83",
    "Barangay 84",
    "Barangay 85",
    "Barangay 86",
    "Barangay 87",
    "Barangay 88",
    "Barangay 89",
    "Barangay 90",
    "Barangay 91",
    "Barangay 92",
    "Barangay 93",
    "Barangay 94",
    "Barangay 95",
    "Barangay 96",
    "Barangay 97",
    "Barangay 98",
    "Barangay 99",
    "Barangay 100",
    "Barangay 101",
    "Barangay 102",
    "Barangay 103",
    "Barangay 104",
    "Barangay 105",
    "Barangay 106",
    "Barangay 107",
    "Barangay 108",
    "Barangay 109",
    "Barangay 110",
    "Barangay 111",
    "Barangay 112",
    "Barangay 113",
    "Barangay 114",
    "Barangay 115",
    "Barangay 116",
    "Barangay 117",
    "Barangay 118",
    "Barangay 119",
    "Barangay 120",
    "Barangay 121",
    "Barangay 122",
    "Barangay 123",
    "Barangay 124",
    "Barangay 125",
    "Barangay 126",
    "Barangay 127",
    "Barangay 128",
    "Barangay 129",
    "Barangay 130",
    "Barangay 131",
    "Barangay 132",
    "Barangay 133",
    "Barangay 134",
    "Barangay 135",
    "Barangay 136",
    "Barangay 137",
    "Barangay 138",
    "Barangay 139",
    "Barangay 140",
    "Barangay 141",
    "Barangay 142",
    "Barangay 143",
    "Barangay 144",
    "Barangay 145",
    "Barangay 146",
    "Barangay 147",
    "Barangay 148",
    "Barangay 149",
    "Barangay 150",
    "Barangay 151",
    "Barangay 152",
    "Barangay 153",
    "Barangay 154",
    "Barangay 155",
    "Barangay 156",
    "Barangay 157",
    "Barangay 158",
    "Barangay 159",
    "Barangay 160",
    "Barangay 161",
    "Barangay 162",
    "Barangay 163",
    "Barangay 164",
    "Barangay 165",
    "Barangay 166",
    "Barangay 167",
    "Barangay 168",
    "Barangay 169",
    "Barangay 170",
    "Barangay 171",
    "Barangay 172",
    "Barangay 173",
    "Barangay 174",
    "Barangay 175",
    "Barangay 176",
    "Barangay 176-A",
    "Barangay 176-B",
    "Barangay 176-C",
    "Barangay 176-D",
    "Barangay 176-E",
    "Barangay 176-F",
    "Barangay 177",
    "Barangay 178",
    "Barangay 179",
    "Barangay 180",
    "Barangay 181",
    "Barangay 182",
    "Barangay 183",
    "Barangay 184",
    "Barangay 185",
    "Barangay 186",
    "Barangay 187",
    "Barangay 188",
  ].sort(sortBarangayNames),

  "Las Piñas City": [
    "Almanza Uno",
    "Daniel Fajardo",
    "Elias Aldana",
    "Ilaya",
    "Manuyo Uno",
    "Pamplona Lupa Uno",
    "Talon Uno",
    "Zapote",
    "Almanza Dos",
    "B.F. International Village",
    "Manuyo Dos",
    "Pamplona Dos",
    "Pamplona Tres",
    "Pilar",
    "Pulang Lupa Dos",
    "Talon Dos",
    "Talon Tres",
    "Talon Kuatro",
    "Talon Singko",
  ].sort(sortBarangayNames),

  "Makati City": [
    "Bangkal",
    "Bel-Air",
    "Carmona",
    "Dasmariñas",
    "Forbes Park",
    "Guadalupe Nuevo",
    "Guadalupe Nuevo",
    "Kasilawan",
    "La Paz",
    "Magallanes",
    "Olympia",
    "Palanan",
    "Pinagkaisahan",
    "Pio Del Pilar",
    "Poblacion",
    "San Antonio",
    "San Isidro",
    "San Lorenzo",
    "Santa Cruz",
    "Singkamas",
    "Tejeros",
    "Urdaneta",
    "Valenzuela",
  ].sort(sortBarangayNames),

  "Malabon City": [
    "Acacia",
    "Baritan",
    "Bayan-bayanan",
    "Catmon",
    "Concepcion",
    "Dampalit",
    "Flore",
    "Hulong Duhat",
    "Ibaba",
    "Longos",
    "Maysilo",
    "Muzon",
    "Niugan",
    "Panghulo",
    "Potrero",
    "San Agustin",
    "Santolan",
    "Tañong",
    "Tinajeros",
    "Tonsuya",
    "Tugatog",
  ].sort(sortBarangayNames),

  "Mandaluyong City": [
    "Addition Hills",
    "Bagong Silang",
    "Barangka Drive",
    "Barangka Ibaba",
    "Barangka Ilaya",
    "Barangka Itaas",
    "Burol",
    "Buayang Bato",
    "Daan Bakasl",
    "Hagdang Bato Itaas",
    "Hagdang Bato Libis",
    "Harapin Ang Bukas",
    "Highway Hills",
    "Mabini-J. Rizal",
    "Malamig",
    "Mauway",
    "Namayan",
    "New Zañiga",
    "Old Zañiga",
    "Pag-asa",
    "Plainview",
    "Pleasant Hills",
    "Poblacion",
    "San Jose",
    "Vergara",
    "Wack=wack Greenhills",
  ].sort(sortBarangayNames),

  Manila: [
    "Tondo I",
    "Tondo II",
    "Binondo",
    "Quiapo",
    "San Nicolas",
    "Santa Cruz",
    "Sampaloc",
    "San Miguel",
    "Santa Cruz",
    "Ermita",
    "Intramuros",
    "Malate",
    "Paco",
    "Pandacan",
    "Port Area",
    "Santa Ana",
  ].sort(sortBarangayNames),

  "Marikina City": [
    "Barangka",
    "Calumpang",
    "Concepcion Dos",
    "Concepcion Uno",
    "Fortune",
    "Industrial Valley Complex",
    "Jesus de la Peña",
    "Malanday",
    "Marikina Heights",
    "Nangka",
    "Parang",
    "San Roque",
    "Santa Elena",
    "Santo Niño",
    "Tañong",
    "Tumana",
  ].sort(sortBarangayNames),

  "Muntinlupa City": [
    "Alabang",
    "Ayala Alabang",
    "Bayanan",
    "Buli",
    "Cupang",
    "Poblacion",
    "Putatan",
    "Sucat",
    "Tunasan",
  ].sort(sortBarangayNames),

  "Navotas City": [
    "Bagumbayan North",
    "Bagumbayan South",
    "Bangkulasi",
    "Daanghari",
    "Navotas East",
    "Navotas West",
    "NBBS Dagat-Dagatan",
  ].sort(sortBarangayNames),

  "Parañaque City": [
    "Baclaran",
    "BF Homes",
    "Don Bosco",
    "Don Galo",
    "La Huerta",
    "Marcelo Green",
    "Merville",
    "Moonwalk",
    "San Antonio",
    "San Dionisio",
    "San Isidro",
    "San Martin de Porres",
    "Santo Niño",
    "Sun Valley",
    "Tambo",
    "Vitalez",
  ].sort(sortBarangayNames),

  "Pasay City": [
    "Barangay 1",
    "Barangay 2",
    "Barangay 3",
    "Barangay 4",
    "Barangay 5",
    "Barangay 6",
    "Barangay 7",
    "Barangay 8",
    "Barangay 9",
    "Barangay 10",
    "Barangay 11",
    "Barangay 12",
    "Barangay 13",
    "Barangay 14",
    "Barangay 15",
    "Barangay 16",
    "Barangay 17",
    "Barangay 18",
    "Barangay 19",
    "Barangay 20",
    "Barangay 21",
    "Barangay 22",
    "Barangay 23",
    "Barangay 24",
    "Barangay 25",
    "Barangay 26",
    "Barangay 27",
    "Barangay 28",
    "Barangay 29",
    "Barangay 30",
    "Barangay 31",
    "Barangay 32",
    "Barangay 33",
    "Barangay 34",
    "Barangay 35",
    "Barangay 36",
    "Barangay 37",
    "Barangay 38",
    "Barangay 39",
    "Barangay 40",
    "Barangay 41",
    "Barangay 42",
    "Barangay 43",
    "Barangay 44",
    "Barangay 45",
    "Barangay 46",
    "Barangay 47",
    "Barangay 48",
    "Barangay 49",
    "Barangay 50",
    "Barangay 51",
    "Barangay 52",
    "Barangay 53",
    "Barangay 54",
    "Barangay 55",
    "Barangay 56",
    "Barangay 57",
    "Barangay 58",
    "Barangay 59",
    "Barangay 60",
    "Barangay 61",
    "Barangay 62",
    "Barangay 63",
    "Barangay 64",
    "Barangay 65",
    "Barangay 66",
    "Barangay 67",
    "Barangay 68",
    "Barangay 69",
    "Barangay 70",
    "Barangay 71",
    "Barangay 72",
    "Barangay 73",
    "Barangay 74",
    "Barangay 75",
    "Barangay 76",
    "Barangay 77",
    "Barangay 78",
    "Barangay 79",
    "Barangay 80",
    "Barangay 81",
    "Barangay 82",
    "Barangay 83",
    "Barangay 84",
    "Barangay 85",
    "Barangay 86",
    "Barangay 87",
    "Barangay 88",
    "Barangay 89",
    "Barangay 90",
    "Barangay 91",
    "Barangay 92",
    "Barangay 93",
    "Barangay 94",
    "Barangay 95",
    "Barangay 96",
    "Barangay 97",
    "Barangay 98",
    "Barangay 99",
    "Barangay 100",
    "Barangay 101",
    "Barangay 102",
    "Barangay 103",
    "Barangay 104",
    "Barangay 105",
    "Barangay 106",
    "Barangay 107",
    "Barangay 108",
    "Barangay 109",
    "Barangay 110",
    "Barangay 111",
    "Barangay 112",
    "Barangay 113",
    "Barangay 114",
    "Barangay 115",
    "Barangay 116",
    "Barangay 117",
    "Barangay 118",
    "Barangay 119",
    "Barangay 120",
    "Barangay 121",
    "Barangay 122",
    "Barangay 123",
    "Barangay 124",
    "Barangay 125",
    "Barangay 126",
    "Barangay 127",
    "Barangay 128",
    "Barangay 129",
    "Barangay 130",
    "Barangay 131",
    "Barangay 132",
    "Barangay 133",
    "Barangay 134",
    "Barangay 135",
    "Barangay 136",
    "Barangay 137",
    "Barangay 138",
    "Barangay 139",
    "Barangay 140",
    "Barangay 141",
    "Barangay 142",
    "Barangay 143",
    "Barangay 144",
    "Barangay 145",
    "Barangay 146",
    "Barangay 147",
    "Barangay 148",
    "Barangay 149",
    "Barangay 150",
    "Barangay 151",
    "Barangay 152",
    "Barangay 153",
    "Barangay 154",
    "Barangay 155",
    "Barangay 156",
    "Barangay 157",
    "Barangay 158",
    "Barangay 159",
    "Barangay 160",
    "Barangay 161",
    "Barangay 162",
    "Barangay 163",
    "Barangay 164",
    "Barangay 165",
    "Barangay 166",
    "Barangay 167",
    "Barangay 168",
    "Barangay 169",
    "Barangay 170",
    "Barangay 171",
    "Barangay 172",
    "Barangay 173",
    "Barangay 174",
    "Barangay 175",
    "Barangay 176",
    "Barangay 177",
    "Barangay 178",
    "Barangay 179",
    "Barangay 180",
    "Barangay 181",
    "Barangay 182",
    "Barangay 183",
    "Barangay 184",
    "Barangay 185",
    "Barangay 186",
    "Barangay 187",
    "Barangay 188",
    "Barangay 189",
    "Barangay 190",
    "Barangay 191",
    "Barangay 192",
    "Barangay 193",
    "Barangay 194",
    "Barangay 195",
    "Barangay 196",
    "Barangay 197",
    "Barangay 198",
    "Barangay 199",
    "Barangay 200",
    "Barangay 201",
  ].sort(sortBarangayNames),

  "Pasig City": [
    "Bagong Ilog",
    "Bagong Katipunan",
    "Bambang",
    "Buting",
    "Dela Paz",
    "Kalawaan",
    "Kapitolyo",
    "Kapasigan",
    "Malinao",
    "Manggahan",
    "Maybunga",
    "Napico",
    "Oranbo",
    "Palatiw",
    "Pinagbuhatan",
    "San Joaquin",
  ].sort(sortBarangayNames),

  Pateros: [
    "Aguho",
    "Magtanggol",
    "Martirez del 96",
    "Poblacion",
    "San Pedro",
    "San Roque",
    "Santa Ana",
    "Santo Rosario–Kanluran",
    "Santo Rosario–Silangan",
    "Tabacalera",
  ].sort(sortBarangayNames),

  "Quezon City": [
    "Alicia",
    "Amihan",
    "Apolonio Samson",
    "Aurora",
    "Baesa",
    "Bagbag",
    "Bagumbahay",
    "Bagong Lipunan ng Crame",
    "Bagong Pag-asa",
    "Bagong Silangan",
    "Bagumbayan",
    "Bahay Toro",
    "Balingasa",
    "Bayanihan",
    "Blue Ridge A",
    "Blue Ridge B",
    "Botocan",
    "Bungad",
    "Camp Aguinaldo",
    "Central",
    "Claro",
    "Commonwealth",
    "New Era",
    "Kristong Hari",
    "Culiat",
    "Damar",
    "Damayang Lagi",
    "Del Monte",
    " Dioquino Zobel",
    "Doña Imelda",
    "Doña Josefa",
    "Don Manuel",
    "Duyan-duyan",
    "E. Rodriguez",
    "East Kamias",
    "Escopa I",
    "Escopa II",
    "Escopa III",
    "Escopa IV",
    "Fairview",
    "N.S. Amoranto",
    "Gulod",
    "Horseshoe",
    "Immaculate Concepcion",
    "Kaligayahan",
    "Kalusugan",
    "Kamuning",
    "Katipunan",
    "Kaunlaran",
    "Krus na Ligas",
    "Laging Handa",
    "Libis",
    "Lourdes",
    "Loyola Heights",
    "Maharlika",
    "Malaya",
    "Manresa",
    "Mangga",
    "Mariana",
    "Mariblo",
    "Marilag",
    "Masagana",
    "Masambong",
    "Santo Domingo",
    "Matangdang Balara",
    "Milgrosa",
    "Nagkaisaing Nayon",
    "Nayong Kaunlaran",
    "Novaliches Proper",
    "Obrero",
    "Old Capitol Site",
    "Paang Bundok",
    "Pag-ibig Sa Nayon",
    "Paligsahan",
    "Paltok",
    "Pansol",
    "Paraiso",
    "Pasong Putik Proper",
    "Pasong Tamo",
    "Phil-Am",
    "Pinyahan",
    "Pinagkaisahan",
    "Project 6",
    "Quirino 2-A",
    "Quirino 2-B",
    "Quirino 2-C",
    "Quirino 3-A",
    "Ramon Magsaysay",
    "Roxas",
    "Sacred Heart",
    "Saint Ignatius",
    "Saint Peter",
    "Salvacion",
    "San Agustin",
    "San Antonio",
    "San Bartolome",
    "San Isidro",
    "San Isidro Labrador",
    "San Jose",
    "San Martin De Porres",
    "San Roques",
    "San Vicente",
    "Santa Cruz",
    "Santa Lucia",
    "Santa Monica",
    "Santa Teresita",
    "Santo Cristo",
    "Santo Niño",
    "Santol",
    "Sauyo",
    "Sienna",
    "Sikatuna Village",
    "Silangan",
    "Socorro",
    "South Triangle",
    "Tagumpay",
    "Talayan",
    "Talipapa",
    "Tandang Sora",
    "Tatalon",
    "Teachers Village East",
    "Teachers Village West",
    "U.P. Campus",
    "U.P. Village",
    "Ugong Norte",
    "Unang Sigaw",
    "Valencia",
    "Vasra",
    "Veternas Village",
    "Villa Maria Clara",
    "West Kamias",
    "West Triangle",
    "White Plains",
    "Balong Bato",
    "Capri",
    "Sangandaan",
    "Payatas",
    "Batasan Hills",
    "Holy Spirit",
    "Greater Lagro",
    "North Fairview",
  ].sort(sortBarangayNames),

  "San Juan City": [
    "Balong-Bato",
    "Batis",
    "Corazon de Jesus",
    "Ermitaño",
    "Greenhills",
    "Kabayanan",
    "Little Baguio",
    "Little Baguio East",
    "Little Baguio West",
    "Matimyas",
    "Pasadena",
    "Pedro Cruz",
    "Progreso",
    "Rizal",
    "Salapan",
    "San Perfecto",
    "Santo Niño",
    "Santo Tomas",
    "West Crame",
    "West Greenhills",
    "West Poblacion",
  ].sort(sortBarangayNames),

  "Taguig City": [
    "Bagumbayan",
    "Bambang",
    "Calzada",
    "Central Bicutan",
    "Central Signal Village",
    "Fort Bonifacio",
    "Hagonoy",
    "Ibayo-Tipas",
    "Katuparan",
    "Ligid-Tipas",
    "Lower Bicutan",
    "Maharlika Village",
    "Napindan",
    "New Lower Bicutan",
    "Palingon",
    "Pembo",
    "Pitogo",
    "Post Proper Northside",
    "Post Proper Southside",
    "Rizal",
    "San Miguel",
    "Santa Ana",
    "Tuktukan",
    "Ususan",
    "Wawa",
    "Western Bicutan",
    "Upper Bicutan",
    "South Daang Hari",
    "South Signal Village",
    "South Cembo",
  ].sort(sortBarangayNames),

  "Valenzuela City": [
    "Arkong Bato",
    "Balangkas",
    "Bignay",
    "Bisig",
    "Canumay East",
    "Canumay West",
    "Coloong",
    "Dalandanan",
    "Lingunan",
    "Malinta",
    "Mabolo",
    "Malanday",
    "Maysan",
    "Palasan",
    "Parada",
    "Pariancillo Villa",
  ].sort(sortBarangayNames),
};

type CustomSelectProps = {
  label: string;
  placeholder: string;
  value: string;
  options: string[];
  error?: string;
  disabled?: boolean;
  onSelect: (value: string) => void;
};

function CustomSelect({
  label,
  placeholder,
  value,
  options,
  error,
  disabled = false,
  onSelect,
}: CustomSelectProps) {
  const [visible, setVisible] = useState(false);

  const openDropdown = () => {
    if (!disabled) {
      Keyboard.dismiss();
      setVisible(true);
    }
  };

  return (
    <>
      <Text style={styles.label}>{label}</Text>
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={openDropdown}
        style={[
          styles.customSelectButton,
          error && styles.inputError,
          disabled && styles.customSelectDisabled,
        ]}
      >
        <View style={styles.customSelectTextWrap}>
          <Text style={styles.customSelectSmallLabel}>{placeholder}</Text>
          <Text
            style={[
              styles.customSelectValue,
              !value && styles.customSelectPlaceholder,
            ]}
            numberOfLines={1}
          >
            {value || placeholder}
          </Text>
        </View>
        <Ionicons
          name={visible ? "chevron-up" : "chevron-down"}
          size={20}
          color="#db2777"
        />
      </TouchableOpacity>
      {!!error && <Text style={styles.errorText}>{error}</Text>}

      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={() => setVisible(false)}
      >
        <View style={styles.dropdownOverlay}>
          <View style={styles.dropdownCard}>
            <View style={styles.dropdownHeader}>
              <Text style={styles.dropdownTitle}>{placeholder}</Text>
              <TouchableOpacity onPress={() => setVisible(false)}>
                <Ionicons name="close" size={24} color="#db2777" />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.dropdownScroll}
              contentContainerStyle={styles.dropdownScrollContent}
              showsVerticalScrollIndicator={false}
            >
              {options.map((item) => {
                const selected = item === value;

                return (
                  <TouchableOpacity
                    key={item}
                    activeOpacity={0.8}
                    style={[
                      styles.dropdownOption,
                      selected && styles.dropdownOptionSelected,
                    ]}
                    onPress={() => {
                      Keyboard.dismiss();
                      onSelect(item);
                      setVisible(false);
                    }}
                  >
                    <Text
                      style={[
                        styles.dropdownOptionText,
                        selected && styles.dropdownOptionTextSelected,
                      ]}
                    >
                      {item}
                    </Text>
                    {selected && (
                      <Ionicons
                        name="checkmark-circle"
                        size={20}
                        color="#db2777"
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

/* -------------------------------------------
   SIGNUP COMPONENT
-------------------------------------------- */

export default function SignupScreen() {
  const router = useRouter();

  const today = new Date();

  const latestAllowedBirthday = new Date();
  latestAllowedBirthday.setFullYear(latestAllowedBirthday.getFullYear() - 18);
  latestAllowedBirthday.setHours(23, 59, 59, 999);

  const earliestAllowedBirthday = new Date(1900, 0, 1);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [region, setRegion] = useState<RegionType | "">("");
  const [municipality, setMunicipality] = useState("");
  const [barangay, setBarangay] = useState("");

  const [birthday, setBirthday] = useState<Date | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);

  const [messengerUsername, setMessengerUsername] = useState("");
  const [messengerLink, setMessengerLink] = useState("");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const calculateAge = (date: Date) => {
    const currentDate = new Date();

    let age = currentDate.getFullYear() - date.getFullYear();
    const monthDifference = currentDate.getMonth() - date.getMonth();

    if (
      monthDifference < 0 ||
      (monthDifference === 0 && currentDate.getDate() < date.getDate())
    ) {
      age--;
    }

    return age;
  };

  const validatePassword = (pwd: string) => {
    if (pwd.length < 8 || pwd.length > 30) {
      return "Password must be 8–30 characters.";
    }

    if (!/[A-Z]/.test(pwd)) {
      return "Password must contain at least 1 uppercase.";
    }

    if (!/\d/.test(pwd)) {
      return "Password must contain at least 1 number.";
    }

    return "";
  };

  const formatBirthday = (date: Date | null) => {
    if (!date) return "Select Birthday";

    return date.toLocaleDateString("en-PH", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  const formatBirthdayForFirestore = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  };

  const openTermsModal = () => {
    setShowTermsModal(true);
  };

  const closeTermsModal = () => {
    setShowTermsModal(false);
  };

  const checkDuplicateAccount = async (
    cleanEmail: string,
    cleanUsername: string
  ) => {
    const usersRef = collection(db, "users");

    const emailQuery = query(usersRef, where("email", "==", cleanEmail));
    const usernameQuery = query(usersRef, where("username", "==", cleanUsername));
    const usernameLowerQuery = query(
      usersRef,
      where("usernameLower", "==", cleanUsername.toLowerCase())
    );

    const [emailSnapshot, usernameSnapshot, usernameLowerSnapshot] =
      await Promise.all([
        getDocs(emailQuery),
        getDocs(usernameQuery),
        getDocs(usernameLowerQuery),
      ]);

    const duplicateErrors: Record<string, string> = {};

    if (!emailSnapshot.empty) {
      duplicateErrors.email = "This email has already been taken.";
    }

    if (!usernameSnapshot.empty || !usernameLowerSnapshot.empty) {
      duplicateErrors.username = "This username has already been taken.";
    }

    return duplicateErrors;
  };

  const getSignupErrorMessage = (error: any) => {
    if (error?.code === "auth/email-already-in-use") {
      return "This email has already been taken.";
    }

    if (error?.code === "permission-denied") {
      return "Unable to check duplicate account details. Please check your Firebase rules.";
    }

    return error?.message || "Something went wrong.";
  };

  const handleSignup = async () => {
    const newErrors: Record<string, string> = {};
    const cleanEmail = email.trim().toLowerCase();
    const cleanUsername = username.trim();

    if (!firstName.trim()) newErrors.firstName = "Required.";
    if (!lastName.trim()) newErrors.lastName = "Required.";
    if (!cleanUsername) newErrors.username = "Required.";
    if (!region) newErrors.region = "Required.";
    if (!municipality) newErrors.municipality = "Required.";
    if (!barangay) newErrors.barangay = "Required.";
    if (!birthday) newErrors.birthday = "Required.";
    if (!messengerUsername.trim()) newErrors.messengerUsername = "Required.";
    if (!messengerLink.trim()) newErrors.messengerLink = "Required.";
    else if (!/^https:\/\//i.test(messengerLink.trim())) {
      newErrors.messengerLink = "Messenger link must start with https://";
    }
    if (!cleanEmail) newErrors.email = "Required.";
    if (!acceptedTerms) {
      newErrors.terms = "Please accept the Terms & Conditions.";
    }

    if (!password) {
      newErrors.password = "Required.";
    } else {
      const pwdError = validatePassword(password);
      if (pwdError) newErrors.password = pwdError;
    }

    if (!confirmPassword) {
      newErrors.confirmPassword = "Required.";
    } else if (password !== confirmPassword) {
      newErrors.confirmPassword = "Passwords do not match.";
    }

    if (birthday) {
      const selectedBirthday = new Date(
        birthday.getFullYear(),
        birthday.getMonth(),
        birthday.getDate()
      );

      if (Number.isNaN(selectedBirthday.getTime())) {
        newErrors.birthday = "Invalid birthday. Please select a valid date.";
      } else if (selectedBirthday > today) {
        newErrors.birthday = "Birthday cannot be in the future.";
      } else if (calculateAge(selectedBirthday) < 18) {
        newErrors.birthday =
          "You must be at least 18 years old to create a Closet Loop account.";
      }
    }

    setErrors(newErrors);

    if (Object.keys(newErrors).length > 0) {
      return;
    }

    setLoading(true);

    try {
      const duplicateErrors = await checkDuplicateAccount(
        cleanEmail,
        cleanUsername
      );

      if (Object.keys(duplicateErrors).length > 0) {
        setErrors((prev) => ({ ...prev, ...duplicateErrors }));
        return;
      }

      const birthdayString = formatBirthdayForFirestore(birthday!);

      await signUp(
        firstName.trim(),
        lastName.trim(),
        cleanUsername,
        cleanEmail,
        region,
        municipality,
        barangay,
        password,
        birthdayString,
        messengerUsername.trim(),
        messengerLink.trim()
      );

      Alert.alert(
        "Registration Submitted",
        "Your registration request was submitted successfully.\n\nWe sent a verification email to your inbox. Please verify your email first before logging in. If you cannot find the email, check your spam or junk folder.",
        [
          {
            text: "OK",
            onPress: () => router.push("/login"),
          },
        ]
      );
    } catch (error: any) {
      const message = getSignupErrorMessage(error);

      if (message === "This email has already been taken.") {
        setErrors((prev) => ({ ...prev, email: message }));
      } else {
        Alert.alert("Signup Failed", message);
      }
    } finally {
      setLoading(false);
    }
  };

  const passwordsMatch =
    password.length > 0 &&
    confirmPassword.length > 0 &&
    password === confirmPassword;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: "#fff7fb" }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 24}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.title}>Create Account</Text>
        <Text style={styles.subtitle}>
          Fill in your details to register your account.
        </Text>

        <Text style={styles.label}>Name</Text>
        <TextInput
          placeholder="First Name"
          placeholderTextColor="#9ca3af"
          value={firstName}
          onChangeText={(t) => {
            setFirstName(t);
            if (errors.firstName) setErrors((p) => ({ ...p, firstName: "" }));
          }}
          style={[styles.input, errors.firstName && styles.inputError]}
        />
        {errors.firstName && (
          <Text style={styles.errorText}>{errors.firstName}</Text>
        )}

        <TextInput
          placeholder="Last Name"
          placeholderTextColor="#9ca3af"
          value={lastName}
          onChangeText={(t) => {
            setLastName(t);
            if (errors.lastName) setErrors((p) => ({ ...p, lastName: "" }));
          }}
          style={[styles.input, errors.lastName && styles.inputError]}
        />
        {errors.lastName && (
          <Text style={styles.errorText}>{errors.lastName}</Text>
        )}

        <Text style={styles.label}>Username</Text>
        <TextInput
          placeholder="Username"
          placeholderTextColor="#9ca3af"
          value={username}
          onChangeText={(t) => {
            setUsername(t);
            if (errors.username) setErrors((p) => ({ ...p, username: "" }));
          }}
          style={[styles.input, errors.username && styles.inputError]}
          autoCapitalize="none"
        />
        {errors.username && (
          <Text style={styles.errorText}>{errors.username}</Text>
        )}

        <Text style={styles.label}>Messenger Username</Text>
        <View
          style={[
            styles.messengerRow,
            errors.messengerUsername && styles.inputError,
          ]}
        >
          <Text style={styles.messengerAt}>@</Text>
          <TextInput
            placeholder="yourusername"
            placeholderTextColor="#9ca3af"
            value={messengerUsername}
            onChangeText={(t) => {
              setMessengerUsername(t);
              if (errors.messengerUsername) {
                setErrors((p) => ({ ...p, messengerUsername: "" }));
              }
            }}
            style={styles.messengerInput}
            autoCapitalize="none"
          />
        </View>
        {errors.messengerUsername && (
          <Text style={styles.errorText}>{errors.messengerUsername}</Text>
        )}

        <Text style={styles.label}>Messenger Link</Text>
        <TextInput
          placeholder="https://m.me/yourusername"
          placeholderTextColor="#9ca3af"
          value={messengerLink}
          onChangeText={(t) => {
            setMessengerLink(t);
            if (errors.messengerLink) {
              setErrors((p) => ({ ...p, messengerLink: "" }));
            }
          }}
          style={[styles.input, errors.messengerLink && styles.inputError]}
          autoCapitalize="none"
        />
        {errors.messengerLink && (
          <Text style={styles.errorText}>{errors.messengerLink}</Text>
        )}

        <Text style={styles.label}>Email</Text>
        <TextInput
          placeholder="Email"
          placeholderTextColor="#9ca3af"
          value={email}
          onChangeText={(t) => {
            setEmail(t);
            if (errors.email) setErrors((p) => ({ ...p, email: "" }));
          }}
          style={[styles.input, errors.email && styles.inputError]}
          autoCapitalize="none"
          keyboardType="email-address"
        />
        {errors.email && <Text style={styles.errorText}>{errors.email}</Text>}

        <CustomSelect
          label="Region"
          placeholder="Select Region"
          value={region}
          options={[...regions]}
          error={errors.region}
          onSelect={(v) => {
            setRegion(v as RegionType);
            setMunicipality("");
            setBarangay("");
            if (errors.region) setErrors((p) => ({ ...p, region: "" }));
            if (errors.municipality) {
              setErrors((p) => ({ ...p, municipality: "" }));
            }
            if (errors.barangay) setErrors((p) => ({ ...p, barangay: "" }));
          }}
        />

        {region && (
          <CustomSelect
            label="Municipality / City"
            placeholder="Select Municipality / City"
            value={municipality}
            options={municipalities[region] || []}
            error={errors.municipality}
            onSelect={(v) => {
              setMunicipality(v);
              setBarangay("");
              if (errors.municipality) {
                setErrors((p) => ({ ...p, municipality: "" }));
              }
              if (errors.barangay) {
                setErrors((p) => ({ ...p, barangay: "" }));
              }
            }}
          />
        )}

        {municipality && (
          <CustomSelect
            label="Barangay"
            placeholder="Select Barangay"
            value={barangay}
            options={barangays[municipality] || []}
            error={errors.barangay}
            onSelect={(v) => {
              setBarangay(v);
              if (errors.barangay) setErrors((p) => ({ ...p, barangay: "" }));
            }}
          />
        )}

        <Text style={styles.label}>Birthday</Text>
        <TouchableOpacity
          style={[styles.calendarButton, errors.birthday && styles.inputError]}
          onPress={() => setShowDatePicker(true)}
        >
          <View style={styles.calendarLeft}>
            <View style={styles.calendarIconWrap}>
              <Ionicons name="calendar-outline" size={20} color="#ffffff" />
            </View>

            <View>
              <Text style={styles.calendarTitle}>Calendar</Text>
              <Text style={styles.calendarValue}>
                {formatBirthday(birthday)}
              </Text>
            </View>
          </View>

          <Ionicons name="chevron-down" size={20} color="#db2777" />
        </TouchableOpacity>

        <Text style={styles.birthdayHint}>
          You must be at least 18 years old to register.
        </Text>

        {errors.birthday && (
          <View style={styles.warningCard}>
            <View style={styles.warningIconWrap}>
              <Ionicons name="alert-circle" size={20} color="#be123c" />
            </View>
            <Text style={styles.warningText}>{errors.birthday}</Text>
          </View>
        )}

        {showDatePicker && (
          <DateTimePicker
            value={birthday || latestAllowedBirthday}
            mode="date"
            display={Platform.OS === "ios" ? "spinner" : "default"}
            minimumDate={earliestAllowedBirthday}
            maximumDate={today}
            onChange={(_, selectedDate) => {
              setShowDatePicker(false);

              if (selectedDate) {
                const cleanSelectedDate = new Date(
                  selectedDate.getFullYear(),
                  selectedDate.getMonth(),
                  selectedDate.getDate()
                );

                setBirthday(cleanSelectedDate);

                if (errors.birthday) {
                  setErrors((p) => ({ ...p, birthday: "" }));
                }
              }
            }}
            accentColor="#db2777"
            textColor="#be185d"
            themeVariant="light"
          />
        )}

        <Text style={styles.label}>Password</Text>
        <View
          style={[styles.passwordContainer, errors.password && styles.inputError]}
        >
          <TextInput
            placeholder="Password"
            placeholderTextColor="#9ca3af"
            value={password}
            onChangeText={(t) => {
              setPassword(t);
              if (errors.password) {
                setErrors((p) => ({ ...p, password: "" }));
              }
            }}
            secureTextEntry={!showPassword}
            style={styles.passwordInput}
            autoCapitalize="none"
          />

          <TouchableOpacity onPress={() => setShowPassword((p) => !p)}>
            <Ionicons
              name={showPassword ? "eye" : "eye-off"}
              size={22}
              color="#db2777"
            />
          </TouchableOpacity>
        </View>
        {errors.password && (
          <Text style={styles.errorText}>{errors.password}</Text>
        )}

        <Text style={styles.label}>Confirm Password</Text>
        <View
          style={[
            styles.passwordContainer,
            (errors.confirmPassword ||
              (!passwordsMatch && confirmPassword)) &&
              styles.inputError,
          ]}
        >
          <TextInput
            placeholder="Confirm Password"
            placeholderTextColor="#9ca3af"
            value={confirmPassword}
            onChangeText={(t) => {
              setConfirmPassword(t);
              if (errors.confirmPassword) {
                setErrors((p) => ({ ...p, confirmPassword: "" }));
              }
            }}
            secureTextEntry={!showConfirmPassword}
            style={styles.passwordInput}
            autoCapitalize="none"
          />

          <TouchableOpacity onPress={() => setShowConfirmPassword((p) => !p)}>
            <Ionicons
              name={showConfirmPassword ? "eye" : "eye-off"}
              size={22}
              color="#db2777"
            />
          </TouchableOpacity>
        </View>

        {!errors.confirmPassword &&
          confirmPassword.length > 0 &&
          !passwordsMatch && (
            <Text style={styles.errorText}>Passwords do not match.</Text>
          )}

        {errors.confirmPassword && (
          <Text style={styles.errorText}>{errors.confirmPassword}</Text>
        )}

        <View style={styles.termsRow}>
          <TouchableOpacity
            onPress={() => {
              setAcceptedTerms((prev) => !prev);
              if (errors.terms) setErrors((p) => ({ ...p, terms: "" }));
            }}
            activeOpacity={0.8}
            style={styles.termsCheckboxButton}
          >
            <Ionicons
              name={acceptedTerms ? "checkbox" : "square-outline"}
              size={24}
              color="#db2777"
              style={styles.termsCheckbox}
            />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={openTermsModal}
            activeOpacity={0.8}
            style={styles.termsTextWrapper}
          >
            <Text style={styles.termsText}>
              I agree to the{" "}
              <Text style={styles.termsLink}>Terms & Conditions</Text> and{" "}
              <Text style={styles.termsLink}>Disclaimer</Text>
            </Text>
          </TouchableOpacity>
        </View>

        {errors.terms && <Text style={styles.errorText}>{errors.terms}</Text>}

        <Modal
          visible={showTermsModal}
          transparent
          animationType="slide"
          onRequestClose={closeTermsModal}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Terms & Conditions</Text>
                <TouchableOpacity onPress={closeTermsModal}>
                  <Ionicons name="close" size={24} color="#db2777" />
                </TouchableOpacity>
              </View>

              <ScrollView
                style={styles.modalScroll}
                contentContainerStyle={styles.modalScrollContent}
                showsVerticalScrollIndicator={false}
              >

                <Text style={styles.modalMainHeading}>
                  ClosetLoop Terms & Conditions
                </Text>
                

                <View style={styles.termsModalCard}>
                  <Text style={styles.modalSectionTitle}>
                    Account and Information
                  </Text>
                  <Text style={styles.modalParagraph}>
                    By creating and using an account, you agree to provide true,
                    accurate, and complete information and to keep your login
                    details secure and confidential.
                  </Text>
                </View>

                <View style={styles.termsModalCard}>
                  <Text style={styles.modalSectionTitle}>Responsible Use</Text>
                  <Text style={styles.modalParagraph}>
                    Communicate respectfully with other users. Use the platform
                    only for lawful swaps, giveaways, DIY sharing, and community
                    participation.
                  </Text>
                </View>

                <View style={styles.termsModalCard}>
                  <Text style={styles.modalSectionTitle}>
                    Transactions, Meet-ups, and Exchanges
                  </Text>
                  <Text style={styles.modalParagraph}>
                    ClosetLoop is a platform that connects users. We do not
                    handle payment, delivery protection, or item verification.
                    All meet-ups, exchanges, and arrangements between users are
                    done at your own risk.
                  </Text>
                </View>

                <View style={styles.termsModalCard}>
                  <Text style={styles.modalSectionTitle}>
                    Safety and Reporting
                  </Text>
                  <Text style={styles.modalParagraph}>
                    Meet in safe public places, inspect items carefully, and
                    report suspicious behavior, scams, or harmful content
                    through the app so it can be reviewed.
                  </Text>
                </View>

                <View style={styles.termsModalCard}>
                  <Text style={styles.modalSectionTitle}>Privacy and Data</Text>
                  <Text style={styles.modalParagraph}>
                    Your profile, listings, likes, saves, and transaction
                    activity may be stored to support app features. You can
                    manage profile details, notification settings, and account
                    actions inside Settings.
                  </Text>
                </View>

                <View style={styles.termsModalCard}>
                  <Text style={styles.modalSectionTitle}>
                    Updates to These Terms
                  </Text>
                  <Text style={styles.modalParagraph}>
                    These terms may be updated as features improve. The app
                    should keep this page aligned with the signup agreement so
                    users see consistent rules in both places.
                  </Text>
                </View>

                <View style={styles.termsNoticeCard}>
                  <Ionicons
                    name="information-circle-outline"
                    size={18}
                    color="#de638a"
                  />
                  <Text style={styles.termsNoticeText}>
                    If a policy changes in the future, this page and the signup
                    agreement should stay aligned so users always see one
                    consistent set of rules.
                  </Text>
                </View>
              </ScrollView>

              <TouchableOpacity
                style={styles.modalButton}
                onPress={closeTermsModal}
              >
                <Text style={styles.modalButtonText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        <TouchableOpacity
          onPress={handleSignup}
          disabled={loading}
          style={[styles.signupBtn, loading && styles.signupBtnDisabled]}
        >
          <Text style={styles.signupBtnText}>
            {loading ? "Creating Account..." : "Register"}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => router.push("/login")}>
          <Text style={styles.link}>Already have an account? Login</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/* -------------------------------------------
   PINK THEME STYLES
-------------------------------------------- */

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingBottom: 40,
    backgroundColor: "#fff7fb",
  },

  title: {
    fontSize: 28,
    fontWeight: "900",
    textAlign: "center",
    marginBottom: 8,
    paddingTop: 55,
    color: "#db2777",
  },

  subtitle: {
    textAlign: "center",
    color: "#9d174d",
    marginBottom: 18,
    fontSize: 14,
  },

  label: {
    fontWeight: "700",
    color: "#be185d",
    marginBottom: 6,
    marginTop: 10,
  },

  input: {
    borderWidth: 1,
    borderColor: "#fbcfe8",
    padding: 12,
    borderRadius: 14,
    backgroundColor: "#fff0f6",
    marginBottom: 6,
    color: "#374151",
  },

  inputError: {
    borderColor: "#ff4d6d",
    backgroundColor: "#ffe0e6",
  },

  errorText: {
    color: "#be123c",
    fontSize: 12,
    marginBottom: 6,
  },

  birthdayHint: {
    fontSize: 12,
    color: "#9d174d",
    marginBottom: 8,
    marginTop: -2,
  },

  warningCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ffe4ec",
    borderWidth: 1,
    borderColor: "#fb7185",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    marginBottom: 8,
  },

  warningIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#fecdd3",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },

  warningText: {
    flex: 1,
    color: "#be123c",
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 19,
  },

  messengerRow: {
    flexDirection: "row",
    alignItems: "center",
    borderColor: "#fbcfe8",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: "#fff0f6",
    marginBottom: 6,
  },

  messengerAt: {
    fontSize: 18,
    fontWeight: "700",
    color: "#be185d",
    marginRight: 6,
  },

  messengerInput: {
    flex: 1,
    fontSize: 14,
    color: "#374151",
  },

  customSelectButton: {
    borderWidth: 1,
    borderColor: "#fbcfe8",
    borderRadius: 14,
    backgroundColor: "#fff0f6",
    marginBottom: 6,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  customSelectDisabled: {
    opacity: 0.6,
  },

  customSelectTextWrap: {
    flex: 1,
    marginRight: 10,
  },

  customSelectSmallLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#9d174d",
    marginBottom: 3,
  },

  customSelectValue: {
    color: "#374151",
    fontSize: 14,
    fontWeight: "600",
  },

  customSelectPlaceholder: {
    color: "#9ca3af",
    fontWeight: "500",
  },

  dropdownOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.35)",
    justifyContent: "center",
    paddingHorizontal: 18,
  },

  dropdownCard: {
    backgroundColor: "#fff7fb",
    borderRadius: 22,
    padding: 16,
    maxHeight: "75%",
    borderWidth: 1,
    borderColor: "#fbcfe8",
  },

  dropdownHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#fbcfe8",
    marginBottom: 8,
  },

  dropdownTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#db2777",
  },

  dropdownScroll: {
    maxHeight: 420,
  },

  dropdownScrollContent: {
    paddingVertical: 6,
  },

  dropdownOption: {
    borderWidth: 1,
    borderColor: "#fbcfe8",
    backgroundColor: "#fff0f6",
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 14,
    marginBottom: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  dropdownOptionSelected: {
    borderColor: "#db2777",
    backgroundColor: "#fce7f3",
  },

  dropdownOptionText: {
    flex: 1,
    color: "#4b5563",
    fontSize: 14,
    fontWeight: "600",
    marginRight: 8,
  },

  dropdownOptionTextSelected: {
    color: "#be185d",
    fontWeight: "900",
  },

  calendarButton: {
    borderWidth: 1,
    borderColor: "#f9a8d4",
    borderRadius: 16,
    backgroundColor: "#fff0f6",
    paddingHorizontal: 14,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },

  calendarLeft: {
    flexDirection: "row",
    alignItems: "center",
  },

  calendarIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#ec4899",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },

  calendarTitle: {
    fontSize: 12,
    color: "#9d174d",
    fontWeight: "700",
    marginBottom: 2,
  },

  calendarValue: {
    color: "#374151",
    fontSize: 14,
    fontWeight: "600",
  },

  passwordContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderColor: "#fbcfe8",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: "#fff0f6",
    marginBottom: 6,
  },

  passwordInput: {
    flex: 1,
    color: "#374151",
  },

  termsRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginTop: 10,
    marginBottom: 6,
  },

  termsCheckboxButton: {
    marginRight: 10,
    marginTop: 1,
  },

  termsCheckbox: {
    marginTop: 1,
  },

  termsTextWrapper: {
    flex: 1,
  },

  termsText: {
    flex: 1,
    color: "#4b5563",
    lineHeight: 22,
  },

  termsLink: {
    color: "#db2777",
    fontWeight: "700",
    textDecorationLine: "underline",
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.35)",
    justifyContent: "center",
    paddingHorizontal: 18,
  },

  modalCard: {
    backgroundColor: "#fff7fb",
    borderRadius: 20,
    padding: 18,
    maxHeight: "80%",
    borderWidth: 1,
    borderColor: "#fbcfe8",
  },

  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },

  modalTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#db2777",
  },

  modalScroll: {
    marginBottom: 14,
  },

  modalScrollContent: {
    paddingBottom: 8,
  },

  modalSectionTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#be185d",
    marginTop: 8,
    marginBottom: 6,
  },

  modalParagraph: {
    fontSize: 14,
    lineHeight: 22,
    color: "#4b5563",
    marginBottom: 12,
  },

  modalMainHeading: {
    fontSize: 20,
    fontWeight: "800",
    color: "#333",
    marginBottom: 4,
  },

  termsModalCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#f3d9f3",
    backgroundColor: "#fff0f6",
    padding: 14,
    marginTop: 12,
  },

  termsNoticeCard: {
    marginTop: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#f3d9f3",
    backgroundColor: "#fffafc",
    padding: 14,
    flexDirection: "row",
    alignItems: "flex-start",
  },

  termsNoticeText: {
    flex: 1,
    fontSize: 12.5,
    color: "#6b7280",
    lineHeight: 18,
    marginLeft: 8,
  },

  modalButton: {
    backgroundColor: "#db2777",
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
  },

  modalButtonText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 15,
  },

  signupBtn: {
    backgroundColor: "#db2777",
    paddingVertical: 14,
    alignItems: "center",
    borderRadius: 14,
    marginTop: 12,
  },

  signupBtnDisabled: {
    opacity: 0.7,
  },

  signupBtnText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 16,
  },

  link: {
    marginTop: 20,
    textAlign: "center",
    color: "#db2777",
    fontWeight: "600",
  },
});
