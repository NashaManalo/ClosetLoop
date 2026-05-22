import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Picker } from "@react-native-picker/picker";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { getAuth } from "firebase/auth";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import React, { useEffect, useState } from "react";
import {
  Image,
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
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "./components/AppHeader";
import { db } from "../src/firebase/firebaseConfig";

const THEME = {
  accent: "#de638a",
  background: "#fff",
  card: "#fff0f6",
  border: "#f3d9f3",
  text: "#333",
  muted: "#6b7280",
  danger: "#be123c",
  warningBg: "#ffe4ec",
  warningBorder: "#fb7185",
  success: "#16a34a",
};

type FormErrors = {
  firstName?: string;
  lastName?: string;
  username?: string;
  messengerUsername?: string;
  messengerLink?: string;
  region?: string;
  municipality?: string;
  barangay?: string;
  birthday?: string;
};

type FeedbackState = {
  visible: boolean;
  title: string;
  message: string;
  variant: "success" | "warning" | "danger";
  onClose: null | (() => void);
};

type ConfirmState = {
  visible: boolean;
  title: string;
  message: string;
  confirmText: string;
  detailLines: string[];
  onConfirm: null | (() => void | Promise<void>);
};

const regions = ["NCR"] as const;
const municipalities: Record<string, string[]> = {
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
  ].sort(),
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
  ].sort(),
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
  ].sort(),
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
  ].sort(),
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
  ].sort(),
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
  ].sort(),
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
  ].sort(),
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
  ].sort(),
  "Navotas City": [
    "Bagumbayan North",
    "Bagumbayan South",
    "Bangkulasi",
    "Daanghari",
    "Navotas East",
    "Navotas West",
    "NBBS Dagat-Dagatan",
  ].sort(),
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
  ].sort(),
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
  ].sort(),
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
  ].sort(),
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
  ].sort(),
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
  ].sort(),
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
  ].sort(),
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
    "Pinagsama",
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
    "South Daang Hari",
    "South Signal Village",
    "South Cembo",
    "South Daang Hari",
    "South Signal Village",
    "South Cembo",
  ].sort(),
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
  ].sort(),
};

/* ─────────────────────────────
   MAIN COMPONENT
───────────────────────────── */
export default function EditProfileScreen() {
  const router = useRouter();
  const auth = getAuth();
  const user = auth.currentUser;
  const uid = user?.uid;

  const [photoURL, setPhotoURL] = useState<string | null>(null);
  const [username, setUsername] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [region, setRegion] = useState("");
  const [municipality, setMunicipality] = useState("");
  const [barangayValue, setBarangayValue] = useState("");
  const [birthday, setBirthday] = useState<Date | null>(null);
  const [bio, setBio] = useState(""); // ✅ NEW: bio state
  const [messengerUsername, setMessengerUsername] = useState("");
  const [messengerLink, setMessengerLink] = useState("");
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [showPhotoSourceModal, setShowPhotoSourceModal] = useState(false);
  const [feedbackModal, setFeedbackModal] = useState<FeedbackState>({
    visible: false,
    title: "",
    message: "",
    variant: "success",
    onClose: null,
  });
  const [confirmModal, setConfirmModal] = useState<ConfirmState>({
    visible: false,
    title: "",
    message: "",
    confirmText: "Save Changes",
    detailLines: [],
    onConfirm: null,
  });

  // keep original values for comparison in confirmation
  const [originalProfile, setOriginalProfile] = useState<any | null>(null);

  const showFeedbackModal = ({
    title,
    message,
    variant = "success",
    onClose = null,
  }: {
    title: string;
    message: string;
    variant?: FeedbackState["variant"];
    onClose?: null | (() => void);
  }) => {
    setFeedbackModal({
      visible: true,
      title,
      message,
      variant,
      onClose,
    });
  };

  const closeFeedbackModal = () => {
    const onClose = feedbackModal.onClose;
    setFeedbackModal({
      visible: false,
      title: "",
      message: "",
      variant: "success",
      onClose: null,
    });
    onClose?.();
  };

  const openConfirmModal = ({
    title,
    message,
    confirmText,
    detailLines,
    onConfirm,
  }: Omit<ConfirmState, "visible">) => {
    setConfirmModal({
      visible: true,
      title,
      message,
      confirmText,
      detailLines,
      onConfirm,
    });
  };

  const closeConfirmModal = () => {
    setConfirmModal({
      visible: false,
      title: "",
      message: "",
      confirmText: "Save Changes",
      detailLines: [],
      onConfirm: null,
    });
  };

  const clearError = (field: keyof FormErrors) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      return { ...prev, [field]: undefined };
    });
  };

  const loading = saving || uploadingImage;
  const errorList = Object.values(errors).filter(Boolean);

  /* ─── Load current profile ─── */
  useEffect(() => {
    const loadProfile = async () => {
      if (!uid) return;
      try {
        const snap = await getDoc(doc(db, "users", uid));
        if (snap.exists()) {
          const data = snap.data() as any;
          const regionVal = data.location?.region || data.region || "";
          const municipalityVal =
            data.location?.municipality || data.municipality || "";
          const barangayVal = data.location?.barangay || "";
          const birthdayStr = data.birthday || null;
          const photo = data.photoURL || null;
          const bioVal = data.bio || "";
          const messengerUserVal = data.messengerUsername || "";
          const messengerLinkVal = data.messengerLink || "";

          setUsername(data.username || "");
          setFirstName(data.firstName || "");
          setLastName(data.lastName || "");
          setRegion(regionVal);
          setMunicipality(municipalityVal);
          setBarangayValue(barangayVal);
          setBirthday(birthdayStr ? new Date(birthdayStr) : null);
          setPhotoURL(photo);
          setBio(bioVal);
          setMessengerUsername(messengerUserVal);
          setMessengerLink(messengerLinkVal);

          setOriginalProfile({
            username: data.username || "",
            firstName: data.firstName || "",
            lastName: data.lastName || "",
            region: regionVal,
            municipality: municipalityVal,
            barangay: barangayVal,
            birthday: birthdayStr,
            photoURL: photo,
            bio: bioVal,
            messengerUsername: messengerUserVal,
            messengerLink: messengerLinkVal,
          });
        }
      } catch (e) {
        console.error("Error loading profile:", e);
      }
    };
    loadProfile();
  }, [uid]);

  /* ─── Image Picker ─── */
  const ensureMediaPermissions = async () => {
    const lib = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (lib.status !== "granted") {
      showFeedbackModal({
        title: "Permission required",
        message: "Please allow photo library access to update your profile photo.",
        variant: "warning",
      });
      return false;
    }
    return true;
  };

  const chooseImageSource = () => {
    setShowPhotoSourceModal(true);
  };

  const takePhoto = async () => {
    setShowPhotoSourceModal(false);
    const cam = await ImagePicker.requestCameraPermissionsAsync();
    if (cam.status !== "granted") {
      showFeedbackModal({
        title: "Permission required",
        message: "Camera permission is needed to take a profile photo.",
        variant: "warning",
      });
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.8 });
    if (!result.canceled) uploadImage(result.assets[0].uri);
  };

  const pickFromGallery = async () => {
    setShowPhotoSourceModal(false);
    const ok = await ensureMediaPermissions();
    if (!ok) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.8,
    });
    if (!result.canceled) uploadImage(result.assets[0].uri);
  };

  const uploadImage = async (uri: string) => {
    try {
      setUploadingImage(true);
      const formData = new FormData();
      formData.append(
        "file",
        {
          uri,
          type: "image/jpeg",
          name: `profile_${Date.now()}.jpg`,
        } as any
      );
      formData.append("upload_preset", "unsigned_present");
      formData.append("cloud_name", "ds63bguzo");

      const res = await fetch(
        "https://api.cloudinary.com/v1_1/ds63bguzo/image/upload",
        { method: "POST", body: formData }
      );
      const data = await res.json();
      if (data.secure_url) {
        setPhotoURL(data.secure_url);
        showFeedbackModal({
          title: "Photo updated",
          message: "Your profile photo is ready to be saved with the rest of your changes.",
        });
      } else {
        showFeedbackModal({
          title: "Upload failed",
          message: "Could not upload the selected image.",
          variant: "danger",
        });
      }
    } catch (e) {
      console.error("Upload error:", e);
      showFeedbackModal({
        title: "Upload failed",
        message: "Image upload failed. Please try again.",
        variant: "danger",
      });
    } finally {
      setUploadingImage(false);
    }
  };

  /* ─── Save Profile (with confirmation diff) ─── */
  const saveProfile = async () => {
    if (!uid) {
      showFeedbackModal({
        title: "Account not found",
        message: "Please sign in again before editing your profile.",
        variant: "warning",
      });
      return;
    }

    const trimmedMessengerLink = messengerLink.trim();
    const nextErrors: FormErrors = {};

    if (!firstName.trim()) nextErrors.firstName = "First name is required.";
    if (!lastName.trim()) nextErrors.lastName = "Last name is required.";
    if (!username.trim()) nextErrors.username = "Username is required.";
    if (!messengerUsername.trim()) {
      nextErrors.messengerUsername = "Messenger username is required.";
    }
    if (!trimmedMessengerLink) {
      nextErrors.messengerLink = "Messenger link is required.";
    } else if (!/^https:\/\//i.test(trimmedMessengerLink)) {
      nextErrors.messengerLink = "Messenger link must start with https://";
    }
    if (!region) nextErrors.region = "Region is required.";
    if (!municipality) nextErrors.municipality = "Municipality / City is required.";
    if (!barangayValue) nextErrors.barangay = "Barangay is required.";
    if (!birthday) {
      nextErrors.birthday = "Birthday is required.";
    } else {
      const selectedBirthday = new Date(
        birthday.getFullYear(),
        birthday.getMonth(),
        birthday.getDate()
      );
      const today = new Date();

      if (Number.isNaN(selectedBirthday.getTime())) {
        nextErrors.birthday = "Please select a valid birthday.";
      } else if (selectedBirthday > today) {
        nextErrors.birthday = "Birthday cannot be in the future.";
      }
    }

    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    // Build change summary compared to original profile
    let changes: string[] = [];

    if (originalProfile) {
      const origUsername = originalProfile.username || "";
      if (origUsername !== username) {
        changes.push(
          `Username: ${origUsername || "None"} → ${username || "None"}`
        );
      }

      const origFirstName = originalProfile.firstName || "";
      if (origFirstName !== firstName) {
        changes.push(
          `First name: ${origFirstName || "None"} → ${firstName || "None"}`
        );
      }

      const origLastName = originalProfile.lastName || "";
      if (origLastName !== lastName) {
        changes.push(
          `Last name: ${origLastName || "None"} → ${lastName || "None"}`
        );
      }

      const origLocation =
        [
          originalProfile.region,
          originalProfile.municipality,
          originalProfile.barangay,
        ]
          .filter(Boolean)
          .join(", ") || "Not set";

      const newLocation =
        [region, municipality, barangayValue].filter(Boolean).join(", ") ||
        "Not set";

      if (origLocation !== newLocation) {
        changes.push(`Location: ${origLocation} → ${newLocation}`);
      }

      const origBirthdayStr = originalProfile.birthday || "";
      const newBirthdayStr = birthday
        ? birthday.toISOString().split("T")[0]
        : "";
      if (origBirthdayStr !== newBirthdayStr) {
        changes.push(
          `Birthday: ${origBirthdayStr || "None"} → ${
            newBirthdayStr || "None"
          }`
        );
      }

      const origBio = originalProfile.bio || "";
      if (origBio !== bio) {
        changes.push(
          `Bio: "${origBio || "None"}" → "${bio || "None"}"`
        );
      }
      if ((originalProfile.messengerUsername || "") !== messengerUsername) {
        changes.push(
          `Messenger username: ${originalProfile.messengerUsername || "None"} → ${messengerUsername || "None"}`
        );
      }
      if ((originalProfile.messengerLink || "") !== messengerLink) {
        changes.push(
          `Messenger link: ${originalProfile.messengerLink || "None"} → ${messengerLink || "None"}`
        );
      }

      if (originalProfile.photoURL !== photoURL) {
        changes.push("Profile photo: updated");
      }
    }

    if (changes.length === 0) {
      showFeedbackModal({
        title: "No changes detected",
        message: "Update any profile detail first before saving.",
        variant: "warning",
      });
      return;
    }

    const warningText =
      changes.length >= 4
        ? "You changed several details. Save only when everything looks final so other users can still recognize your profile."
        : "Review your updates before saving them to your profile.";

    openConfirmModal({
      title: "Save Changes",
      message: warningText,
      confirmText: "Save Changes",
      detailLines: changes,
      onConfirm: async () => {
        try {
          setSaving(true);
          await updateDoc(doc(db, "users", uid), {
            username: username.trim(),
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            photoURL,
            messengerUsername: messengerUsername.trim(),
            messengerLink: trimmedMessengerLink,
            location: {
              region,
              municipality,
              barangay: barangayValue,
            },
            birthday: birthday ? birthday.toISOString().split("T")[0] : null,
            bio,
          });
          showFeedbackModal({
            title: "Profile updated",
            message: "Your changes were saved successfully.",
            onClose: () => router.replace("/profile"),
          });
        } catch (e) {
          console.error("Save error:", e);
          showFeedbackModal({
            title: "Save failed",
            message: "Could not save your profile changes.",
            variant: "danger",
          });
        } finally {
          setSaving(false);
        }
      },
    });
  };

  /* ───────────────────────────────
     UI RENDER
  ─────────────────────────────── */
  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <AppHeader
          title="Edit Profile"
          onBackPress={() => router.back()}
          backgroundColor={THEME.background}
          borderColor={THEME.border}
          showBottomBorder
        />

        <ScrollView
          contentContainerStyle={styles.container}
          showsVerticalScrollIndicator={false}
        >
        {errorList.length > 0 && (
          <View style={styles.warningCard}>
            <View style={styles.warningIconWrap}>
              <Ionicons name="alert-circle" size={20} color={THEME.danger} />
            </View>
            <View style={styles.warningContent}>
              <Text style={styles.warningTitle}>Please review your details</Text>
              <Text style={styles.warningText}>
                {errorList[0]}
                {errorList.length > 1 ? `\n${errorList[1]}` : ""}
              </Text>
            </View>
          </View>
        )}

        {/* Profile Photo */}
        <View style={{ alignItems: "center", marginBottom: 20 }}>
          <TouchableOpacity onPress={chooseImageSource} disabled={loading}>
            {photoURL ? (
              <Image source={{ uri: photoURL }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, styles.avatarPlaceholder]}>
                <Ionicons name="person" size={60} color="#999" />
              </View>
            )}
            <View style={styles.cameraIcon}>
              <Ionicons
                name={uploadingImage ? "cloud-upload-outline" : "camera"}
                size={18}
                color="#fff"
              />
            </View>
          </TouchableOpacity>
          <Text style={styles.helperText}>
            {uploadingImage
              ? "Uploading selected photo..."
              : "Tap your photo to add or replace it."}
          </Text>
        </View>

        {/* First Name */}
        <View style={{ marginBottom: 12 }}>
          <Text style={styles.label}>First Name</Text>
          <TextInput
            value={firstName}
            onChangeText={(value) => {
              setFirstName(value);
              clearError("firstName");
            }}
            placeholder="Enter your first name"
            placeholderTextColor="#9ca3af"
            style={[styles.input, errors.firstName && styles.inputError]}
          />
          {errors.firstName && <Text style={styles.errorText}>{errors.firstName}</Text>}
        </View>

        {/* Last Name */}
        <View style={{ marginBottom: 12 }}>
          <Text style={styles.label}>Last Name</Text>
          <TextInput
            value={lastName}
            onChangeText={(value) => {
              setLastName(value);
              clearError("lastName");
            }}
            placeholder="Enter your last name"
            placeholderTextColor="#9ca3af"
            style={[styles.input, errors.lastName && styles.inputError]}
          />
          {errors.lastName && <Text style={styles.errorText}>{errors.lastName}</Text>}
        </View>

        {/* Username */}
        <View style={{ marginBottom: 12 }}>
          <Text style={styles.label}>Username</Text>
          <TextInput
            value={username}
            onChangeText={(value) => {
              setUsername(value);
              clearError("username");
            }}
            placeholder="Enter your username"
            autoCapitalize="none"
            placeholderTextColor="#9ca3af"
            style={[styles.input, errors.username && styles.inputError]}
          />
          {errors.username && <Text style={styles.errorText}>{errors.username}</Text>}
        </View>

        {/* Messenger username */}
        <View style={{ marginBottom: 12 }}>
          <Text style={styles.label}>Messenger Username</Text>
          <View
            style={[
              styles.messengerRow,
              errors.messengerUsername && styles.inputError,
            ]}
          >
            <Text style={styles.messengerAt}>@</Text>
            <TextInput
              value={messengerUsername}
              onChangeText={(value) => {
                setMessengerUsername(value.replace(/^@+/, ""));
                clearError("messengerUsername");
              }}
              placeholder="yourname"
              placeholderTextColor="#9ca3af"
              autoCapitalize="none"
              style={styles.messengerInput}
            />
          </View>
          {errors.messengerUsername && (
            <Text style={styles.errorText}>{errors.messengerUsername}</Text>
          )}
        </View>

        {/* Messenger link */}
        <View style={{ marginBottom: 12 }}>
          <Text style={styles.label}>Messenger Link</Text>
          <TextInput
            value={messengerLink}
            onChangeText={(value) => {
              setMessengerLink(value);
              clearError("messengerLink");
            }}
            placeholder="https://m.me/yourname"
            autoCapitalize="none"
            placeholderTextColor="#9ca3af"
            style={[styles.input, errors.messengerLink && styles.inputError]}
          />
          {errors.messengerLink && (
            <Text style={styles.errorText}>{errors.messengerLink}</Text>
          )}
        </View>

        {/* Bio (optional, 150 chars) */}
        <View style={{ marginBottom: 12 }}>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <Text style={styles.label}>Bio (Optional)</Text>
            <Text style={styles.charCount}>{bio.length}/150</Text>
          </View>
          <TextInput
            value={bio}
            onChangeText={setBio}
            placeholder="Tell something about yourself"
            placeholderTextColor="#9ca3af"
            style={[styles.input, styles.bioInput]}
            multiline
            maxLength={150}
          />
        </View>

        {/* Birthday */}
        <Text style={styles.label}>Birthday</Text>
        <TouchableOpacity
          style={[styles.calendarButton, errors.birthday && styles.inputError]}
          onPress={() => setShowDatePicker(true)}
        >
          <View style={styles.calendarLeft}>
            <View style={styles.calendarIconWrap}>
              <Ionicons name="calendar-outline" size={20} color="#fff" />
            </View>
            <View>
              <Text style={styles.calendarTitle}>Calendar</Text>
              <Text style={styles.calendarValue}>
                {birthday ? birthday.toDateString() : "Select your birthday"}
              </Text>
            </View>
          </View>
          <Ionicons name="chevron-down" size={20} color={THEME.accent} />
        </TouchableOpacity>
        {errors.birthday && <Text style={styles.errorText}>{errors.birthday}</Text>}
        {showDatePicker && (
          <DateTimePicker
            value={birthday || new Date(2000, 0, 1)}
            mode="date"
            display="default"
            onChange={(event, selectedDate) => {
              setShowDatePicker(false);
              if (selectedDate) {
                setBirthday(selectedDate);
                clearError("birthday");
              }
            }}
          />
        )}

        {/* Region Picker */}
        <Text style={styles.label}>Region</Text>
        <View style={[styles.pickerWrap, errors.region && styles.inputError]}>
          <Picker
            selectedValue={region}
            onValueChange={(value) => {
              setRegion(value);
              setMunicipality("");
              setBarangayValue("");
              clearError("region");
              clearError("municipality");
              clearError("barangay");
            }}
          >
            <Picker.Item label="Select Region" value="" />
            {regions.map((r: string, idx: number) => (
              <Picker.Item key={idx} label={r} value={r} />
            ))}
          </Picker>
        </View>
        {errors.region && <Text style={styles.errorText}>{errors.region}</Text>}

        {/* Municipality Picker */}
        {region ? (
          <>
            <Text style={styles.label}>Municipality / City</Text>
            <View style={[styles.pickerWrap, errors.municipality && styles.inputError]}>
              <Picker
                selectedValue={municipality}
                onValueChange={(value) => {
                  setMunicipality(value);
                  setBarangayValue("");
                  clearError("municipality");
                  clearError("barangay");
                }}
              >
                <Picker.Item label="Select Municipality" value="" />
                {municipalities[region]?.map((m: string, idx: number) => (
                  <Picker.Item key={idx} label={m} value={m} />
                ))}
              </Picker>
            </View>
            {errors.municipality && (
              <Text style={styles.errorText}>{errors.municipality}</Text>
            )}
          </>
        ) : null}

        {/* Barangay Picker */}
        {municipality ? (
          <>
            <Text style={styles.label}>Barangay</Text>
            <View style={[styles.pickerWrap, errors.barangay && styles.inputError]}>
              <Picker
                selectedValue={barangayValue}
                onValueChange={(value) => {
                  setBarangayValue(value);
                  clearError("barangay");
                }}
              >
                <Picker.Item label="Select Barangay" value="" />
                {barangays[municipality]?.map((b: string, idx: number) => (
                  <Picker.Item key={idx} label={b} value={b} />
                ))}
              </Picker>
            </View>
            {errors.barangay && <Text style={styles.errorText}>{errors.barangay}</Text>}
          </>
        ) : null}

        {/* Buttons */}
        <TouchableOpacity
          style={[styles.saveButton, (saving || uploadingImage) && { opacity: 0.6 }]}
          onPress={saveProfile}
          disabled={saving || uploadingImage}
        >
          <Text style={styles.saveText}>
            {saving ? "Saving..." : "Save Changes"}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.exitButton}
          onPress={() => router.push("/profile")}
        >
          <Text style={styles.exitText}>Exit</Text>
        </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        visible={showPhotoSourceModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowPhotoSourceModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Update Profile Photo</Text>
            <Text style={styles.modalMessage}>
              Choose how you want to add your profile picture.
            </Text>

            <TouchableOpacity style={styles.modalPrimaryButton} onPress={takePhoto}>
              <Text style={styles.modalPrimaryButtonText}>Use Camera</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.modalPrimaryButton}
              onPress={pickFromGallery}
            >
              <Text style={styles.modalPrimaryButtonText}>Choose from Gallery</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.modalSecondaryButton}
              onPress={() => setShowPhotoSourceModal(false)}
            >
              <Text style={styles.modalSecondaryButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={confirmModal.visible}
        transparent
        animationType="fade"
        onRequestClose={closeConfirmModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={[styles.modalIconWrap, styles.modalIconWrapPrimary]}>
              <Ionicons name="save-outline" size={20} color="#fff" />
            </View>
            <Text style={styles.modalTitle}>{confirmModal.title}</Text>
            <Text style={styles.modalMessage}>{confirmModal.message}</Text>

            <ScrollView
              style={styles.changeList}
              contentContainerStyle={styles.changeListContent}
              showsVerticalScrollIndicator={false}
            >
              {confirmModal.detailLines.map((line) => (
                <View key={line} style={styles.changeRow}>
                  <Ionicons name="ellipse" size={8} color={THEME.accent} />
                  <Text style={styles.changeText}>{line}</Text>
                </View>
              ))}
            </ScrollView>

            <TouchableOpacity
              style={styles.modalPrimaryButton}
              onPress={async () => {
                const action = confirmModal.onConfirm;
                closeConfirmModal();
                if (action) await action();
              }}
            >
              <Text style={styles.modalPrimaryButtonText}>
                {confirmModal.confirmText}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.modalSecondaryButton}
              onPress={closeConfirmModal}
            >
              <Text style={styles.modalSecondaryButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={feedbackModal.visible}
        transparent
        animationType="fade"
        onRequestClose={closeFeedbackModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View
              style={[
                styles.modalIconWrap,
                feedbackModal.variant === "success"
                  ? styles.modalIconWrapSuccess
                  : feedbackModal.variant === "warning"
                  ? styles.modalIconWrapWarning
                  : styles.modalIconWrapDanger,
              ]}
            >
              <Ionicons
                name={
                  feedbackModal.variant === "success"
                    ? "checkmark"
                    : feedbackModal.variant === "warning"
                    ? "alert"
                    : "close"
                }
                size={20}
                color="#fff"
              />
            </View>
            <Text style={styles.modalTitle}>{feedbackModal.title}</Text>
            <Text style={styles.modalMessage}>{feedbackModal.message}</Text>

            <TouchableOpacity
              style={styles.modalPrimaryButton}
              onPress={closeFeedbackModal}
            >
              <Text style={styles.modalPrimaryButtonText}>OK</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

/* ─────────────────────────────
   STYLES
───────────────────────────── */
const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: THEME.background, paddingTop: 10 },
  container: {
    flexGrow: 1,
    backgroundColor: THEME.background,
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 40,
  },
  header: {
    height: 68,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingTop: 4,
    borderBottomWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.background,
    position: "relative",
  },
  headerBack: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  headerCenter: {
    position: "absolute",
    left: 56,
    right: 56,
    alignItems: "center",
    justifyContent: "center",
  },
  headerRightPlaceholder: {
    width: 40,
    height: 40,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: THEME.text,
  },
  avatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
  },
  avatarPlaceholder: {
    backgroundColor: THEME.card,
    justifyContent: "center",
    alignItems: "center",
  },
  cameraIcon: {
    position: "absolute",
    bottom: 5,
    right: 5,
    backgroundColor: THEME.accent,
    borderRadius: 15,
    padding: 6,
  },
  helperText: {
    marginTop: 10,
    fontSize: 12,
    color: "#9d174d",
    fontWeight: "600",
  },
  input: {
    borderWidth: 1,
    borderColor: "#fbcfe8",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 6,
    fontSize: 15,
    color: "#374151",
    backgroundColor: "#fff0f6",
  },
  inputError: {
    borderColor: "#ff4d6d",
    backgroundColor: "#ffe0e6",
  },
  label: {
    fontWeight: "700",
    marginBottom: 6,
    color: "#be185d",
  },
  errorText: {
    color: THEME.danger,
    fontSize: 12,
    marginTop: -2,
    marginBottom: 6,
  },
  charCount: {
    fontSize: 12,
    color: THEME.muted,
  },
  bioInput: {
    minHeight: 96,
    textAlignVertical: "top",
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
  pickerWrap: {
    borderWidth: 1,
    borderColor: "#fbcfe8",
    borderRadius: 14,
    marginBottom: 6,
    overflow: "hidden",
    backgroundColor: "#fff0f6",
  },
  saveButton: {
    backgroundColor: "#db2777",
    borderRadius: 16,
    paddingVertical: 14,
    marginTop: 18,
  },
  saveText: {
    textAlign: "center",
    color: "#fff",
    fontWeight: "800",
    fontSize: 16,
  },
  exitButton: {
    borderWidth: 1,
    borderColor: "#fbcfe8",
    borderRadius: 16,
    paddingVertical: 14,
    marginTop: 10,
    backgroundColor: "#fff",
  },
  exitText: {
    textAlign: "center",
    color: "#9d174d",
    fontWeight: "700",
  },
  warningCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: THEME.warningBg,
    borderWidth: 1,
    borderColor: THEME.warningBorder,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    marginBottom: 18,
  },
  warningIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#fecdd3",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
    marginTop: 1,
  },
  warningContent: {
    flex: 1,
  },
  warningTitle: {
    color: THEME.danger,
    fontSize: 13,
    fontWeight: "800",
    marginBottom: 2,
  },
  warningText: {
    color: THEME.danger,
    fontSize: 13,
    lineHeight: 19,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  modalCard: {
    backgroundColor: "#fff7fb",
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: "#fbcfe8",
  },
  modalIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  modalIconWrapPrimary: {
    backgroundColor: THEME.accent,
  },
  modalIconWrapSuccess: {
    backgroundColor: THEME.success,
  },
  modalIconWrapWarning: {
    backgroundColor: "#f59e0b",
  },
  modalIconWrapDanger: {
    backgroundColor: "#ef4444",
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#be185d",
    textAlign: "center",
    marginBottom: 8,
  },
  modalMessage: {
    fontSize: 14,
    lineHeight: 21,
    color: "#4b5563",
    textAlign: "center",
    marginBottom: 14,
  },
  modalPrimaryButton: {
    backgroundColor: "#db2777",
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: "center",
    marginTop: 4,
  },
  modalPrimaryButtonText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 15,
  },
  modalSecondaryButton: {
    borderWidth: 1,
    borderColor: "#fbcfe8",
    backgroundColor: "#fff",
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: "center",
    marginTop: 10,
  },
  modalSecondaryButtonText: {
    color: "#9d174d",
    fontWeight: "700",
    fontSize: 14,
  },
  changeList: {
    maxHeight: 220,
    marginBottom: 6,
  },
  changeListContent: {
    paddingBottom: 2,
  },
  changeRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    paddingVertical: 6,
  },
  changeText: {
    flex: 1,
    color: "#4b5563",
    fontSize: 13,
    lineHeight: 19,
  },
  // removed theme/limit styles intentionally
});
