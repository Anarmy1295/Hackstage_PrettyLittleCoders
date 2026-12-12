// [Owner: Ana]
package com.sona.app.ui.nav

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.ShoppingCart
import androidx.compose.material3.CenterAlignedTopAppBar
import androidx.compose.material3.DrawerValue
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalDrawerSheet
import androidx.compose.material3.ModalNavigationDrawer
import androidx.compose.material3.NavigationDrawerItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.rememberDrawerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.sona.app.data.SonaRepository
import com.sona.app.live.LiveConcertActivity
import com.sona.app.ui.aftermovie.AftermovieScreen
import com.sona.app.ui.components.SonaLogo
import com.sona.app.ui.home.HomeScreen
import com.sona.app.ui.profile.ProfileScreen
import com.sona.app.ui.rental.RentalScreen
import com.sona.app.ui.settings.SettingsScreen
import com.sona.app.ui.theme.SonaColors
import kotlinx.coroutines.launch

private enum class MenuItem(val route: String, val label: String, val icon: ImageVector) {
    HOME("home", "My Concerts", Icons.Default.Home),
    PROFILE("profile", "Profile", Icons.Default.Person),
    RENTAL("rental", "VR Headset Rental", Icons.Default.ShoppingCart),
    SETTINGS("settings", "Settings", Icons.Default.Settings),
}

/** Top bar, burger menu and navigation between the native screens. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SonaApp(repository: SonaRepository, aftermovieConcertId: String?, onAftermovieOpened: () -> Unit) {
    val context = LocalContext.current
    val navController = rememberNavController()
    val drawer = rememberDrawerState(DrawerValue.Closed)
    val scope = rememberCoroutineScope()
    val currentRoute = navController.currentBackStackEntryAsState().value?.destination?.route

    fun openLive(concertId: String) = context.startActivity(LiveConcertActivity.intent(context, concertId))
    fun openMenuItem(item: MenuItem) {
        scope.launch { drawer.close() }
        navController.navigate(item.route) {
            popUpTo(MenuItem.HOME.route)
            launchSingleTop = true
        }
    }

    ModalNavigationDrawer(
        drawerState = drawer,
        drawerContent = {
            ModalDrawerSheet(drawerContainerColor = SonaColors.SurfaceDeep) {
                SonaLogo(Modifier.padding(horizontal = 28.dp, vertical = 20.dp).height(96.dp))
                MenuItem.entries.forEach { item ->
                    NavigationDrawerItem(
                        label = { Text(item.label) },
                        icon = { Icon(item.icon, contentDescription = null) },
                        selected = currentRoute == item.route,
                        onClick = { openMenuItem(item) },
                        modifier = Modifier.padding(horizontal = 12.dp),
                    )
                    Spacer(Modifier.height(4.dp))
                }
            }
        },
    ) {
        Scaffold(
            topBar = {
                CenterAlignedTopAppBar(
                    title = { SonaLogo(Modifier.height(52.dp)) },
                    navigationIcon = {
                        IconButton(onClick = { scope.launch { drawer.open() } }) {
                            Icon(Icons.Default.Menu, contentDescription = "Open menu")
                        }
                    },
                )
            },
        ) { padding ->
            NavHost(navController, startDestination = MenuItem.HOME.route, modifier = Modifier.padding(padding)) {
                composable(MenuItem.HOME.route) {
                    HomeScreen(
                        repository = repository,
                        onOpenLive = ::openLive,
                        onOpenAftermovie = { navController.navigate("aftermovie/$it") },
                        onOpenProfile = { openMenuItem(MenuItem.PROFILE) },
                    )
                }
                composable(MenuItem.PROFILE.route) { ProfileScreen(repository) }
                composable(MenuItem.RENTAL.route) {
                    RentalScreen(repository, onJoin = ::openLive, onOpenProfile = { openMenuItem(MenuItem.PROFILE) })
                }
                composable(MenuItem.SETTINGS.route) { SettingsScreen(repository) }
                composable("aftermovie/{concertId}") { entry ->
                    AftermovieScreen(repository, entry.arguments?.getString("concertId").orEmpty(), onOpenLive = ::openLive)
                }
            }

            // Must come after NavHost: the last registered handler wins, so Back closes the menu first
            BackHandler(enabled = drawer.isOpen) { scope.launch { drawer.close() } }

            // The Live page asked for the Aftermovie. Runs after NavHost has set the graph.
            LaunchedEffect(aftermovieConcertId) {
                if (aftermovieConcertId != null) {
                    navController.navigate("aftermovie/$aftermovieConcertId") { launchSingleTop = true }
                    onAftermovieOpened()
                }
            }
        }
    }
}
